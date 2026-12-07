"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { check, runAction, type ActionResult } from "@/lib/actions";
import { requireUser } from "@/lib/auth/session";
import {
  assignSchema,
  completeSessionSchema,
  exerciseSchema,
  idSchema,
  logSetSchema,
  startSessionSchema,
  templateSchema,
} from "./schemas";

const revalidateGym = () => revalidatePath("/g/[slug]", "layout");

// ---------------------------------------------------------------- Exercises
export async function saveExercise(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  return runAction(
    exerciseSchema,
    input,
    async ({ gymId, exerciseId, ...values }) => {
      const supabase = await createClient();
      if (exerciseId) {
        const rows = check(await supabase.from("exercises").update(values).eq("id", exerciseId).eq("gym_id", gymId).select("id"));
        if (!rows.length) throw { code: "42501" };
        revalidateGym();
        return { id: rows[0].id };
      }
      const row = check(await supabase.from("exercises").insert({ ...values, gym_id: gymId, created_by: user.id }).select("id").single());
      revalidateGym();
      return { id: row.id };
    },
    "Ejercicio guardado.",
  );
}

export async function archiveExercise(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    idSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("exercises").update({ is_archived: true }).eq("id", id).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Ejercicio archivado.",
  );
}

// ---------------------------------------------------------------- Templates
export async function saveTemplate(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requireUser();
  return runAction(
    templateSchema,
    input,
    async ({ gymId, templateId, exercises, ...data }) => {
      const supabase = await createClient();
      const id = check(
        await supabase.rpc("save_workout_template", { p_gym: gymId, p_template: templateId, p_data: data, p_exercises: exercises }),
      );
      revalidateGym();
      return { id };
    },
    "Rutina guardada.",
  );
}

export async function archiveTemplate(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    idSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("workout_templates").update({ is_archived: true }).eq("id", id).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      check(await supabase.from("assigned_workouts").update({ status: "archived" }).eq("template_id", id).eq("gym_id", gymId).eq("status", "active"));
      revalidateGym();
      return null;
    },
    "Rutina archivada.",
  );
}

export async function assignWorkout(input: unknown): Promise<ActionResult<{ count: number }>> {
  const user = await requireUser();
  return runAction(assignSchema, input, async ({ gymId, templateId, memberIds, ...rest }) => {
    const supabase = await createClient();
    // One insert = one transaction. RLS rejects the whole batch if any member is out of scope.
    check(
      await supabase.from("assigned_workouts").insert(
        memberIds.map((member_id) => ({ gym_id: gymId, template_id: templateId, member_id, assigned_by: user.id, ...rest })),
      ),
    );
    revalidateGym();
    return { count: memberIds.length };
  });
}

export async function unassignWorkout(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(
    idSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      const rows = check(await supabase.from("assigned_workouts").update({ status: "archived" }).eq("id", id).eq("gym_id", gymId).select("id"));
      if (!rows.length) throw { code: "42501" };
      revalidateGym();
      return null;
    },
    "Asignación quitada.",
  );
}

// ---------------------------------------------------------------- Sessions (member)
export async function startSession(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  return runAction(startSessionSchema, input, async ({ gymId, assignedWorkoutId, title }) => {
    const supabase = await createClient();
    let templateId: string | null = null;
    let sessionTitle = title ?? "Entrenamiento libre";
    if (assignedWorkoutId) {
      const assignment = check(
        await supabase.from("assigned_workouts").select("template_id").eq("id", assignedWorkoutId).eq("member_id", user.id).single(),
      );
      templateId = assignment.template_id;
      const template = check(await supabase.from("workout_templates").select("name").eq("id", templateId).single());
      sessionTitle = template.name;
    }
    // Resume an unfinished session of the same workout instead of creating duplicates.
    let query = supabase.from("workout_sessions").select("id").eq("gym_id", gymId).eq("member_id", user.id).eq("status", "in_progress");
    query = assignedWorkoutId ? query.eq("assigned_workout_id", assignedWorkoutId) : query.is("assigned_workout_id", null);
    const existing = check(await query.limit(1));
    if (existing.length) return { id: existing[0].id };

    const row = check(
      await supabase
        .from("workout_sessions")
        .insert({ gym_id: gymId, member_id: user.id, assigned_workout_id: assignedWorkoutId, template_id: templateId, title: sessionTitle })
        .select("id")
        .single(),
    );
    return { id: row.id };
  });
}

export async function logSet(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(logSetSchema, input, async ({ gymId, sessionId, exerciseId, reps, weight_kg, duration_seconds }) => {
    const supabase = await createClient();
    const existing = check(
      await supabase.from("workout_session_sets").select("set_number").eq("session_id", sessionId).eq("exercise_id", exerciseId).order("set_number", { ascending: false }).limit(1),
    );
    check(
      await supabase.from("workout_session_sets").insert({
        gym_id: gymId,
        session_id: sessionId,
        exercise_id: exerciseId,
        set_number: (existing[0]?.set_number ?? 0) + 1,
        reps,
        weight_kg,
        duration_seconds,
      }),
    );
    revalidateGym();
    return null;
  });
}

export async function deleteSet(input: unknown): Promise<ActionResult<null>> {
  await requireUser();
  return runAction(idSchema, input, async ({ gymId, id }) => {
    const supabase = await createClient();
    check(await supabase.from("workout_session_sets").delete().eq("id", id).eq("gym_id", gymId));
    revalidateGym();
    return null;
  });
}

export async function completeSession(input: unknown): Promise<ActionResult<{ points: number }>> {
  const user = await requireUser();
  return runAction(completeSessionSchema, input, async ({ gymId, sessionId, perceived_effort, notes }) => {
    const supabase = await createClient();
    const sets = check(await supabase.from("workout_session_sets").select("id", { count: "exact", head: false }).eq("session_id", sessionId).limit(1));
    if (!sets.length) throw { code: "P0001", message: "Registrá al menos una serie antes de terminar." };
    const rows = check(
      await supabase
        .from("workout_sessions")
        .update({ status: "completed", perceived_effort, notes })
        .eq("id", sessionId)
        .eq("member_id", user.id)
        .eq("status", "in_progress")
        .select("id"),
    );
    if (!rows.length) throw { code: "P0001", message: "Este entrenamiento ya estaba terminado." };
    const points = check(
      await supabase.from("points_transactions").select("amount").eq("gym_id", gymId).eq("source_id", sessionId).eq("event_type", "workout_completed"),
    );
    revalidateGym();
    return { points: points.reduce((sum, p) => sum + p.amount, 0) };
  });
}

export async function discardSession(input: unknown): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(
    idSchema,
    input,
    async ({ gymId, id }) => {
      const supabase = await createClient();
      check(await supabase.from("workout_sessions").delete().eq("id", id).eq("gym_id", gymId).eq("member_id", user.id).eq("status", "in_progress"));
      revalidateGym();
      return null;
    },
    "Entrenamiento descartado.",
  );
}
