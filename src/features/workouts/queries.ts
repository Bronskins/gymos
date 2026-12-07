import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";

const EXERCISE_FIELDS = "id, gym_id, name, category, muscle_group, equipment, description, instructions, image_url, video_url" as const;

/** Global library + this gym's custom exercises (RLS hides other gyms'). */
export async function listExercises(supabase: ServerSupabase, gymId: string) {
  const { data, error } = await supabase
    .from("exercises")
    .select(EXERCISE_FIELDS)
    .or(`gym_id.is.null,gym_id.eq.${gymId}`)
    .eq("is_archived", false)
    .order("name");
  if (error) throw error;
  return data;
}

export async function getTemplateWithExercises(supabase: ServerSupabase, templateId: string) {
  const [{ data: template }, { data: items }] = await Promise.all([
    supabase.from("workout_templates").select("*").eq("id", templateId).maybeSingle(),
    supabase
      .from("workout_template_exercises")
      .select("*, exercise:exercises!workout_template_exercises_exercise_id_fkey(id, name, category, muscle_group, equipment, image_url, video_url, instructions, description, gym_id)")
      .eq("template_id", templateId)
      .order("position"),
  ]);
  return template ? { template, items: items ?? [] } : null;
}

/** A member's own session with its logged sets. Returns null for someone else's session. */
export async function getOwnSession(supabase: ServerSupabase, sessionId: string, userId: string) {
  const { data: session } = await supabase
    .from("workout_sessions")
    .select("id, gym_id, member_id, template_id, assigned_workout_id, title, status, started_at, completed_at, perceived_effort, notes")
    .eq("id", sessionId)
    .eq("member_id", userId)
    .maybeSingle();
  if (!session) return null;
  const { data: sets, error } = await supabase
    .from("workout_session_sets")
    .select("id, exercise_id, set_number, reps, weight_kg, duration_seconds, created_at")
    .eq("session_id", sessionId)
    .order("created_at");
  if (error) throw error;
  return { session, sets: sets ?? [] };
}

/**
 * Sets from the member's most recent completed session that included each exercise
 * ("last time" hints in the logger). Looks back over the last 30 completed sessions.
 */
export async function getPreviousSets(supabase: ServerSupabase, gymId: string, userId: string, exerciseIds: string[], excludeSessionId?: string) {
  const result: Record<string, { reps: number | null; weight_kg: number | null; duration_seconds: number | null }[]> = {};
  if (!exerciseIds.length) return result;
  let q = supabase
    .from("workout_sessions")
    .select("id")
    .eq("gym_id", gymId)
    .eq("member_id", userId)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(30);
  if (excludeSessionId) q = q.neq("id", excludeSessionId);
  const { data: sessions } = await q;
  const order = (sessions ?? []).map((s) => s.id);
  if (!order.length) return result;
  const { data: sets } = await supabase
    .from("workout_session_sets")
    .select("session_id, exercise_id, set_number, reps, weight_kg, duration_seconds")
    .in("session_id", order)
    .in("exercise_id", exerciseIds)
    .order("set_number");
  const rank = new Map(order.map((id, i) => [id, i]));
  const best = new Map<string, number>();
  for (const s of sets ?? []) {
    const r = rank.get(s.session_id)!;
    if (!best.has(s.exercise_id) || r < best.get(s.exercise_id)!) best.set(s.exercise_id, r);
  }
  for (const s of sets ?? []) {
    if (rank.get(s.session_id) !== best.get(s.exercise_id)) continue;
    (result[s.exercise_id] ??= []).push({ reps: s.reps, weight_kg: s.weight_kg, duration_seconds: s.duration_seconds });
  }
  return result;
}
