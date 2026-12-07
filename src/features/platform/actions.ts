"use server";

/**
 * GymOS platform (super admin) actions. Every action re-checks platform admin status here,
 * and the database enforces it again (RLS on gyms/subscriptions/plans, explicit checks in RPCs).
 */
import { revalidatePath } from "next/cache";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { gymRefSchema, gymStatusSchema, planActiveSchema, planSchema, platformCreateGymSchema, subscriptionSchema } from "./schemas";

const revalidatePlatform = () => revalidatePath("/platform", "layout");

export async function platformCreateGym(input: unknown): Promise<ActionResult<{ gymId: string; code: string }>> {
  await requirePlatformAdmin();
  return runAction(
    platformCreateGymSchema,
    input,
    async ({ name, slug, planCode, timezone }) => {
      const supabase = await createClient();
      const rows = check(await supabase.rpc("platform_create_gym", { p_name: name, p_slug: slug, p_plan_code: planCode, p_timezone: timezone }));
      revalidatePlatform();
      return { gymId: rows[0].gym_id, code: rows[0].invite_code };
    },
    "Gimnasio creado. Mandale el enlace de invitación de dueño al dueño del gimnasio.",
  );
}

export async function issueOwnerInvite(input: unknown): Promise<ActionResult<{ code: string }>> {
  await requirePlatformAdmin();
  return runAction(
    gymRefSchema,
    input,
    async ({ gymId }) => {
      const supabase = await createClient();
      const code = check(await supabase.rpc("platform_issue_owner_invite", { p_gym: gymId }));
      return { code };
    },
    "Se creó una nueva invitación de dueño. Los enlaces anteriores ya no funcionan.",
  );
}

export async function setGymStatus(input: unknown): Promise<ActionResult<null>> {
  await requirePlatformAdmin();
  return runAction(
    gymStatusSchema,
    input,
    async ({ gymId, status }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("gyms").update({ status }).eq("id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidatePlatform();
      return null;
    },
    "Estado del gimnasio actualizado.",
  );
}

export async function updateSubscription(input: unknown): Promise<ActionResult<null>> {
  await requirePlatformAdmin();
  return runAction(
    subscriptionSchema,
    input,
    async ({ gymId, planId, status, trial_ends_at, current_period_end }) => {
      const supabase = await createClient();
      const rows = check(
        await supabase
          .from("subscriptions")
          .update({ plan_id: planId, status, trial_ends_at, current_period_end })
          .eq("gym_id", gymId)
          .select("id"),
      );
      if (!rows.length) throw { code: "42501" };
      revalidatePlatform();
      return null;
    },
    "Suscripción actualizada.",
  );
}

export async function savePlan(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requirePlatformAdmin();
  return runAction(
    planSchema,
    input,
    async ({ planId, price, ...values }) => {
      const supabase = await createClient();
      const row = { ...values, price_cents: price };
      if (planId) {
        const rows = check(await supabase.from("subscription_plans").update(row).eq("id", planId).select("id"));
        if (!rows.length) throw { code: "42501" };
        revalidatePlatform();
        return { id: rows[0].id };
      }
      const created = check(await supabase.from("subscription_plans").insert(row).select("id").single());
      revalidatePlatform();
      return { id: created.id };
    },
    "Plan guardado.",
  );
}

export async function setPlanActive(input: unknown): Promise<ActionResult<null>> {
  await requirePlatformAdmin();
  return runAction(planActiveSchema, input, async ({ planId, active }) => {
    const supabase = await createClient();
    const rows = check(await supabase.from("subscription_plans").update({ is_active: active }).eq("id", planId).select("id"));
    if (!rows.length) throw { code: "42501" };
    revalidatePlatform();
    return null;
  });
}
