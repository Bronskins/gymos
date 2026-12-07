"use server";

import { revalidatePath } from "next/cache";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { challengeRefSchema, redeemSchema } from "./schemas";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

export async function joinChallenge(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    challengeRefSchema,
    input,
    async ({ gymId, challengeId }) => {
      const supabase = await createClient();
      // RLS only allows joining published, not-yet-ended challenges of the caller's gym.
      check(await supabase.from("challenge_participants").insert({ gym_id: gymId, challenge_id: challengeId, member_id: user.id }));
      revalidateGym();
      return null;
    },
    "You joined the challenge. Your progress is tracked automatically.",
  );
}

export async function leaveChallenge(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    challengeRefSchema,
    input,
    async ({ gymId, challengeId }) => {
      const supabase = await createClient();
      const rows = check(
        await supabase
          .from("challenge_participants")
          .delete()
          .eq("gym_id", gymId)
          .eq("challenge_id", challengeId)
          .eq("member_id", user.id)
          .select("id"),
      );
      if (!rows.length) throw { code: "P0001", message: "Completed challenges can't be left." };
      revalidateGym();
      return null;
    },
    "You left the challenge.",
  );
}

export async function redeemReward(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requireUser();
  return runAction(
    redeemSchema,
    input,
    async ({ rewardId }) => {
      const supabase = await createClient();
      const id = check(await supabase.rpc("redeem_reward", { p_reward: rewardId }));
      revalidateGym();
      return { id };
    },
    "Reward requested! Staff will confirm it at reception.",
  );
}
