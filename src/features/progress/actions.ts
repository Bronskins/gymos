"use server";

import { revalidatePath } from "next/cache";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { bodyMetricSchema, goalSchema, goalStatusSchema, idSchema } from "./schemas";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

export async function addBodyMetric(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    bodyMetricSchema,
    input,
    async ({ gymId, ...values }) => {
      const supabase = await createClient();
      check(await supabase.from("body_metrics").insert({ ...values, gym_id: gymId, member_id: user.id }));
      revalidateGym();
      return null;
    },
    "Medidas guardadas.",
  );
}

export async function deleteBodyMetric(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    idSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("body_metrics").delete().eq("id", id).eq("gym_id", gymId).eq("member_id", user.id).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Registro eliminado.",
  );
}

export async function saveGoal(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    goalSchema,
    input,
    async ({ gymId, goalId, due_on, ...values }) => {
      const supabase = await createClient();
      const data = { ...values, due_on: due_on ?? null };
      if (goalId) {
        const rows = check(await supabase.from("member_goals").update(data).eq("id", goalId).eq("gym_id", gymId).eq("member_id", user.id).select("id"));
        if (!rows.length) throw { code: "42501" };
      } else {
        check(await supabase.from("member_goals").insert({ ...data, gym_id: gymId, member_id: user.id }));
      }
      revalidateGym();
      return null;
    },
    "Objetivo guardado.",
  );
}

export async function setGoalStatus(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(goalStatusSchema, input, async ({ gymId, id, status }) => {
    const supabase = await createClient();
    const rows = check(await supabase.from("member_goals").update({ status }).eq("id", id).eq("gym_id", gymId).eq("member_id", user.id).select("id"));
    if (!rows.length) throw { code: "42501" };
    revalidateGym();
    return null;
  });
}

export async function deleteGoal(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    idSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("member_goals").delete().eq("id", id).eq("gym_id", gymId).eq("member_id", user.id).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Objetivo eliminado.",
  );
}
