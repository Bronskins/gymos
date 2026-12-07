"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import type { GymMembershipRow } from "@/lib/supabase/database.types";
import {
  adjustPointsSchema,
  createInviteSchema,
  inviteIdSchema,
  manualCheckInSchema,
  trainerAssignmentSchema,
  updateMembershipSchema,
} from "./schemas";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

export async function createInvite(input: unknown): Promise<ActionResult<{ code: string }>> {
  const user = await requireUser();
  return runAction(createInviteSchema, input, async ({ gymId, role, label, maxUses, expiresInDays }) => {
    const supabase = await createClient();
    const invite = check(
      await supabase
        .from("gym_invites")
        .insert({
          gym_id: gymId,
          role,
          label: label || null,
          max_uses: maxUses,
          expires_at: expiresInDays ? new Date(Date.now() + expiresInDays * 86400_000).toISOString() : null,
          created_by: user.id,
        })
        .select("code")
        .single(),
    );
    revalidateGym();
    return { code: invite.code };
  });
}

export async function revokeInvite(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    inviteIdSchema,
    input,
    async ({ gymId, inviteId }) => {
      const supabase = await createClient();
      const rows = check(
        await supabase.from("gym_invites").update({ revoked_at: new Date().toISOString() }).eq("id", inviteId).eq("gym_id", gymId).select("id"),
      );
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Invitación revocada.",
  );
}

export async function updateMembership(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    updateMembershipSchema,
    input,
    async ({ gymId, userId, ...changes }) => {
      const supabase = await createClient();
      const patch: Partial<GymMembershipRow> = {};
      if (changes.status !== undefined) patch.status = changes.status;
      if (changes.notes !== undefined) patch.notes = changes.notes;
      if (changes.role !== undefined) patch.role = changes.role;
      if (changes.permissions !== undefined) patch.permissions = changes.permissions;
      if (changes.expires_at !== undefined) patch.expires_at = changes.expires_at;
      // Guard trigger enforces who may change status, roles and permissions.
      const rows = check(await supabase.from("gym_memberships").update(patch).eq("gym_id", gymId).eq("user_id", userId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Membresía actualizada.",
  );
}

export async function assignTrainer(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    trainerAssignmentSchema,
    input,
    async ({ gymId, trainerId, memberId }) => {
      const supabase = await createClient();
      check(await supabase.from("trainer_assignments").insert({ gym_id: gymId, trainer_id: trainerId, member_id: memberId, assigned_by: user.id }));
      revalidateGym();
      return null;
    },
    "Entrenador asignado.",
  );
}

export async function unassignTrainer(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    trainerAssignmentSchema,
    input,
    async ({ gymId, trainerId, memberId }) => {
      const supabase = await createClient();
      check(await supabase.from("trainer_assignments").delete().eq("gym_id", gymId).eq("trainer_id", trainerId).eq("member_id", memberId));
      revalidateGym();
      return null;
    },
    "Entrenador quitado.",
  );
}

export async function adjustPoints(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    adjustPointsSchema,
    input,
    async ({ gymId, memberId, amount, note }) => {
      const supabase = await createClient();
      check(await supabase.rpc("adjust_points", { p_gym: gymId, p_member: memberId, p_amount: amount, p_note: note }));
      revalidateGym();
      return null;
    },
    "Puntos ajustados.",
  );
}

export async function recordManualCheckIn(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    manualCheckInSchema,
    input,
    async ({ gymId, memberId }) => {
      const supabase = await createClient();
      const { error } = await supabase
        .from("attendance_records")
        .insert({ gym_id: gymId, member_id: memberId, method: "manual", recorded_by: user.id });
      if (error?.code === "23505") throw { code: "P0001", message: "Este socio ya registró su ingreso hoy." };
      if (error) throw error;
      revalidateGym();
      return null;
    },
    "Ingreso registrado.",
  );
}

export async function removeCheckIn(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    inviteIdSchema.pick({ gymId: true }).extend({ attendanceId: inviteIdSchema.shape.inviteId }),
    input,
    async ({ gymId, attendanceId }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("attendance_records").delete().eq("id", attendanceId).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Ingreso eliminado y puntos revertidos.",
  );
}
