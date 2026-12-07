"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

export async function markNotificationRead(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(z.object({ id: z.uuid() }), input, async ({ id }) => {
    const supabase = await createClient();
    check(await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id).is("read_at", null));
    revalidateGym();
    return null;
  });
}

export async function markAllNotificationsRead(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    z.object({ gymId: z.uuid() }),
    input,
    async ({ gymId }) => {
      const supabase = await createClient();
      check(
        await supabase
          .from("notifications")
          .update({ read_at: new Date().toISOString() })
          .eq("user_id", user.id)
          .or(`gym_id.is.null,gym_id.eq.${gymId}`)
          .is("read_at", null),
      );
      revalidateGym();
      return null;
    },
    "Estás al día.",
  );
}

export async function deleteNotification(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(z.object({ id: z.uuid() }), input, async ({ id }) => {
    const supabase = await createClient();
    check(await supabase.from("notifications").delete().eq("id", id).eq("user_id", user.id));
    revalidateGym();
    return null;
  });
}
