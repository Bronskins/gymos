import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, Gauge, Layers, Weight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { SessionLogger, type PlannedExercise } from "@/features/workouts/components/session-logger";
import { getOwnSession, getPreviousSets, listExercises } from "@/features/workouts/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { z } from "@/lib/zod";

export const metadata: Metadata = { title: "Entrenamiento" };

export default async function SessionPage({ params }: { params: Promise<{ slug: string; sessionId: string }> }) {
  const { slug, sessionId } = await params;
  if (!z.uuid().safeParse(sessionId).success) notFound();
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const data = await getOwnSession(supabase, sessionId, ctx.user.id);
  if (!data || data.session.gym_id !== ctx.gym.id) notFound();
  const { session, sets } = data;

  const [exercises, { data: planRows }] = await Promise.all([
    listExercises(supabase, ctx.gym.id),
    session.template_id
      ? supabase
          .from("workout_template_exercises")
          .select("exercise_id, sets, reps_min, reps_max, rest_seconds, target_weight_kg, duration_seconds, notes")
          .eq("template_id", session.template_id)
          .order("position")
      : Promise.resolve({ data: [] as PlannedExercise[] }),
  ]);
  const planned: PlannedExercise[] = planRows ?? [];

  // Archived exercises are hidden from the library but may still be in the plan or the log.
  const known = new Set(exercises.map((e) => e.id));
  const missing = [...new Set([...planned.map((p) => p.exercise_id), ...sets.map((s) => s.exercise_id)])].filter((id) => !known.has(id));
  if (missing.length) {
    const { data: extra } = await supabase
      .from("exercises")
      .select("id, gym_id, name, category, muscle_group, equipment, description, instructions, image_url, video_url")
      .in("id", missing);
    exercises.push(...(extra ?? []));
  }
  const base = `/g/${slug}/workouts`;

  if (session.status === "in_progress") {
    const ids = [...new Set([...planned.map((p) => p.exercise_id), ...sets.map((s) => s.exercise_id)])];
    const previous = await getPreviousSets(supabase, ctx.gym.id, ctx.user.id, ids, session.id);
    return (
      <SessionLogger
        gymId={ctx.gym.id}
        slug={slug}
        session={{ id: session.id, title: session.title, started_at: session.started_at }}
        planned={planned}
        sets={sets}
        exercises={exercises}
        previous={previous}
      />
    );
  }

  // ------------------------------------------------------------ Completed summary
  const names = new Map(exercises.map((e) => [e.id, e.name]));
  const groups = new Map<string, typeof sets>();
  for (const s of sets) groups.set(s.exercise_id, [...(groups.get(s.exercise_id) ?? []), s]);
  const volume = sets.reduce((v, s) => v + (s.reps ?? 0) * (s.weight_kg ?? 0), 0);
  const durationSecs = session.completed_at ? Math.round((new Date(session.completed_at).getTime() - new Date(session.started_at).getTime()) / 1000) : null;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={base}>
          <ArrowLeft /> Rutinas
        </Link>
      </Button>
      <PageHeader eyebrow={session.status === "completed" ? "Terminado" : "Abandonado"} title={session.title} description={formatDateTime(session.completed_at ?? session.started_at)} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Duración" value={durationSecs ? formatDuration(durationSecs) : "—"} icon={Clock} />
        <StatCard label="Series" value={formatNumber(sets.length)} icon={Layers} tone="brand" />
        <StatCard label="Volumen" value={volume ? `${formatNumber(Math.round(volume))} kg` : "—"} hint="Reps × peso" icon={Weight} />
        <StatCard label="Esfuerzo" value={session.perceived_effort ? `${session.perceived_effort}/10` : "—"} icon={Gauge} />
      </div>

      {session.notes && (
        <Section title="Notas">
          <p className="text-sm whitespace-pre-line text-zinc-300">{session.notes}</p>
        </Section>
      )}

      <Section title="Ejercicios">
        {groups.size === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="size-4" /> No se registraron series.
          </p>
        ) : (
          <ol className="space-y-5">
            {[...groups.entries()].map(([exerciseId, list]) => (
              <li key={exerciseId}>
                <h3 className="mb-2 font-medium">{names.get(exerciseId) ?? "Ejercicio"}</h3>
                <ol className="space-y-1">
                  {list.map((s) => (
                    <li key={s.id} className="tabular flex gap-4 rounded-lg bg-white/[0.03] px-3 py-1.5 text-sm">
                      <span className="w-12 text-xs text-muted-foreground">Serie {s.set_number}</span>
                      <span>
                        {[s.reps !== null ? `${s.reps} reps` : null, s.weight_kg !== null ? `${s.weight_kg} kg` : null, s.duration_seconds !== null ? formatDuration(s.duration_seconds) : null]
                          .filter(Boolean)
                          .join(" × ")}
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}
