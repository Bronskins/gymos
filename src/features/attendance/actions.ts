"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { createClient } from "@/lib/supabase/server";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import { localDate } from "@/lib/format";

export type KioskToken = { token: string; expiresAt: string; ttlSeconds: number; checkinsToday: number };

/** Staff kiosk: get a fresh signed token (DB verifies staff role) plus today's count. */
export async function issueCheckinToken(input: unknown): Promise<ActionResult<KioskToken>> {
  await requireUser();
  return runAction(z.object({ gymId: z.uuid() }), input, async ({ gymId }) => {
    const supabase = await createClient();
    const issued = check(await supabase.rpc("issue_checkin_token", { p_gym: gymId })) as {
      token: string;
      expires_at: string;
      ttl_seconds: number;
    };
    const { data: gym } = await supabase.from("gyms").select("timezone").eq("id", gymId).single();
    const { count } = await supabase
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", gymId)
      .eq("local_date", localDate(gym?.timezone ?? "UTC"));
    return { token: issued.token, expiresAt: issued.expires_at, ttlSeconds: issued.ttl_seconds, checkinsToday: count ?? 0 };
  });
}

export type CheckInResult = { status: "checked_in" | "already_checked_in"; gymSlug: string; checkedInAt: string; points: number };

/** Member: redeem a scanned token. All validation (signature, expiry, membership, once-per-day) is in check_in(). */
export async function checkIn(input: unknown): Promise<ActionResult<CheckInResult>> {
  await requireUser();
  return runAction(z.object({ token: z.string().min(10).max(300) }), input, async ({ token }) => {
    const supabase = await createClient();
    const r = check(await supabase.rpc("check_in", { p_token: token })) as {
      status: CheckInResult["status"];
      gym_slug: string;
      checked_in_at: string;
      points: number;
    };
    revalidatePath("/g/[slug]", "layout");
    return { status: r.status, gymSlug: r.gym_slug, checkedInAt: r.checked_in_at, points: r.points };
  });
}
