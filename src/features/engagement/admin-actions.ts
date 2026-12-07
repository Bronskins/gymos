"use server";

/**
 * Staff-side challenge and reward management. Authorization lives in the database:
 * RLS requires challenges.manage / rewards.manage, and guard triggers (migration 0011)
 * keep completion and the points ledger system-owned.
 */
import { revalidatePath } from "next/cache";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  challengeRefSchema,
  challengeSchema,
  participantProgressSchema,
  reviewRedemptionSchema,
  rewardActiveSchema,
  rewardRefSchema,
  rewardSchema,
} from "./schemas";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

export async function saveChallenge(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  return runAction(
    challengeSchema,
    input,
    async ({ gymId, challengeId, ...values }) => {
      const supabase = await createClient();
      if (challengeId) {
        const rows = check(await supabase.from("challenges").update(values).eq("id", challengeId).eq("gym_id", gymId).select("id"));
        if (!rows.length) throw { code: "42501" };
        revalidateGym();
        return { id: rows[0].id };
      }
      const row = check(await supabase.from("challenges").insert({ ...values, gym_id: gymId, created_by: user.id }).select("id").single());
      revalidateGym();
      return { id: row.id };
    },
    "Desafío guardado.",
  );
}

export async function deleteChallenge(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    challengeRefSchema,
    input,
    async ({ gymId, challengeId }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("challenges").delete().eq("id", challengeId).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Desafío eliminado.",
  );
}

/** Manual challenges only (enforced by trigger). Reaching the target completes and awards points. */
export async function setParticipantProgress(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    participantProgressSchema,
    input,
    async ({ gymId, participantId, progress }) => {
      const supabase = await createClient();
      const rows = check(
        await supabase.from("challenge_participants").update({ progress }).eq("id", participantId).eq("gym_id", gymId).select("id"),
      );
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Progreso actualizado.",
  );
}

export async function saveReward(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requireUser();
  return runAction(
    rewardSchema,
    input,
    async ({ gymId, rewardId, ...values }) => {
      const supabase = await createClient();
      if (rewardId) {
        const rows = check(await supabase.from("rewards").update(values).eq("id", rewardId).eq("gym_id", gymId).select("id"));
        if (!rows.length) throw { code: "42501" };
        revalidateGym();
        return { id: rows[0].id };
      }
      const row = check(await supabase.from("rewards").insert({ ...values, gym_id: gymId }).select("id").single());
      revalidateGym();
      return { id: row.id };
    },
    "Premio guardado.",
  );
}

export async function setRewardActive(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(rewardActiveSchema, input, async ({ gymId, rewardId, active }) => {
    const supabase = await createClient();
    const rows = check(await supabase.from("rewards").update({ is_active: active }).eq("id", rewardId).eq("gym_id", gymId).select("id"));
    if (!rows.length) throw { code: "42501" };
    revalidateGym();
    return null;
  });
}

/** Refused by the database once the reward has redemptions (archive it instead). */
export async function deleteReward(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    rewardRefSchema,
    input,
    async ({ gymId, rewardId }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("rewards").delete().eq("id", rewardId).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Premio eliminado.",
  );
}

const REVIEW_MESSAGES = {
  approved: "Aprobado. Le avisamos al socio que lo pase a retirar.",
  fulfilled: "Marcado como entregado.",
  rejected: "Rechazado. Se devolvieron los puntos.",
} as const;

export async function reviewRedemption(input: unknown): Promise<ActionResult<{ status: keyof typeof REVIEW_MESSAGES }>> {
  await requireUser();
  const result = await runAction(reviewRedemptionSchema, input, async ({ redemptionId, status, notes }) => {
    const supabase = await createClient();
    check(await supabase.rpc("review_redemption", { p_redemption: redemptionId, p_status: status, p_notes: notes }));
    revalidateGym();
    return { status };
  });
  return result.ok ? { ...result, message: REVIEW_MESSAGES[result.data.status] } : result;
}
