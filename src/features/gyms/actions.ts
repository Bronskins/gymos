"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createGymSchema, gymProfileSchema, gymSettingsSchema, joinGymSchema, pointRulesSchema } from "./schemas";

export async function createGym(input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireUser();
  return runAction(createGymSchema, input, async ({ name, slug, timezone }) => {
    const supabase = await createClient();
    check(await supabase.rpc("create_gym", { p_name: name, p_slug: slug, p_timezone: timezone }));
    return { slug };
  });
}

export async function joinGym(input: unknown): Promise<ActionResult<{ slug: string }>> {
  await requireUser();
  return runAction(joinGymSchema, input, async ({ code }) => {
    const supabase = await createClient();
    const gymId = check(await supabase.rpc("join_gym", { p_code: code }));
    const gym = check(await supabase.from("gyms").select("slug").eq("id", gymId).single());
    return { slug: gym.slug };
  });
}

export async function updateGymProfile(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    gymProfileSchema,
    input,
    async ({ gymId, ...values }) => {
      const supabase = await createClient();
      // RLS: only owners / admins with settings.manage can update; guard trigger blocks status/slug.
      const rows = check(await supabase.from("gyms").update(values).eq("id", gymId).select("slug"));
      if (!rows.length) throw { code: "42501" };
      revalidatePath(`/g/${rows[0].slug}`, "layout");
      return null;
    },
    "Perfil del gimnasio guardado.",
  );
}

export async function updateGymSettings(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    gymSettingsSchema,
    input,
    async ({ gymId, ...values }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("gym_settings").update(values).eq("gym_id", gymId).select("gym_id"));
      if (!rows.length) throw { code: "42501" };
      revalidatePath("/g", "layout");
      return null;
    },
    "Configuración guardada.",
  );
}

export async function updatePointRules(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    pointRulesSchema,
    input,
    async ({ gymId, rules }) => {
      const supabase = await createClient();
      for (const rule of rules) {
        const rows = check(
          await supabase
            .from("point_rules")
            .update({ points: rule.points, is_active: rule.is_active })
            .eq("gym_id", gymId)
            .eq("event_type", rule.event_type)
            .select("event_type"),
        );
        if (!rows.length) throw { code: "42501" };
      }
      revalidatePath("/g", "layout");
      return null;
    },
    "Reglas de puntos guardadas.",
  );
}
