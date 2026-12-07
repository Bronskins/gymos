"use server";

import { revalidatePath } from "next/cache";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { getCurrentProfile, requireUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { notificationPrefsSchema, profileSchema } from "./schemas";

export async function updateProfile(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    profileSchema,
    input,
    async ({ full_name, avatar_url, ...details }) => {
      const supabase = await createClient();
      // New avatars must come from the caller's own folder in the public avatars bucket.
      const current = await getCurrentProfile();
      const ownFolder = `${env.supabaseUrl}/storage/v1/object/public/avatars/${user.id}/`;
      if (avatar_url && avatar_url !== current?.avatar_url && !avatar_url.startsWith(ownFolder)) {
        throw { code: "P0001", message: "Subí tu foto con el botón de carga." };
      }
      check(await supabase.from("profiles").update({ full_name, avatar_url }).eq("id", user.id));
      check(await supabase.from("profile_details").update({ ...details, birth_date: details.birth_date ?? null, gender: details.gender ?? null }).eq("user_id", user.id));
      revalidatePath("/", "layout");
      return null;
    },
    "Perfil guardado.",
  );
}

export async function updateNotificationPrefs(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    notificationPrefsSchema,
    input,
    async (prefs) => {
      const supabase = await createClient();
      check(await supabase.from("profile_details").update({ notification_prefs: prefs }).eq("user_id", user.id));
      return null;
    },
    "Preferencias guardadas.",
  );
}
