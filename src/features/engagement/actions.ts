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
    "Te sumaste al desafío. Tu progreso se registra automáticamente.",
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
      if (!rows.length) throw { code: "P0001", message: "No podés dejar un desafío que ya completaste." };
      revalidateGym();
      return null;
    },
    "Dejaste el desafío.",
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
    "¡Premio solicitado! El staff lo va a confirmar en recepción.",
  );
}
