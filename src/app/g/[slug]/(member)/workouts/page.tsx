import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronRight, Dumbbell, History, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { StartWorkoutButton } from "@/features/workouts/components/session-logger";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Workouts" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function MemberWorkoutsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const base = `/g/${slug}/workouts`;

  const [{ data: assigned }, { data: open }, { data: history }] = await Promise.all([
    supabase
      .from("assigned_workouts")
      .select("id, template_id, days_of_week, notes, starts_on, ends_on")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false }),
    supabase
      .from("workout_sessions")
      .select("id, assigned_workout_id, title, started_at")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false }),
    supabase
      .from("workout_sessions")
      .select("id, title, started_at, completed_at, perceived_effort")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(20),
  ]);

  const templateIds = (assigned ?? []).map((a) => a.template_id);
  const historyIds = (history ?? []).map((h) => h.id);
  const [{ data: templates }, { data: items }, { data: historySets }] = await Promise.all([
    templateIds.length
      ? supabase.from("workout_templates").select("id, name, description, level, goal, estimated_minutes").in("id", templateIds)
      : Promise.resolve({ data: [] }),
    templateIds.length ? supabase.from("workout_template_exercises").select("template_id").in("template_id", templateIds) : Promise.resolve({ data: [] }),
    historyIds.length ? supabase.from("workout_session_sets").select("session_id").in("session_id", historyIds) : Promise.resolve({ data: [] }),
  ]);

  const templateById = new Map((templates ?? []).map((t) => [t.id, t]));
  const exerciseCount = new Map<string, number>();
  for (const i of items ?? []) exerciseCount.set(i.template_id, (exerciseCount.get(i.template_id) ?? 0) + 1);
  const setCount = new Map<string, number>();
  for (const s of historySets ?? []) setCount.set(s.session_id, (setCount.get(s.session_id) ?? 0) + 1);
  const openByAssignment = new Map((open ?? []).map((s) => [s.assigned_workout_id ?? "free", s]));
  const freeOpen = openByAssignment.get("free");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workouts"
        description="Your plan from your trainer, free sessions and everything you've logged."
        actions={
          <Button asChild variant="outline">
            <Link href={`${base}/library`}>
              <BookOpen /> Exercise library
            </Link>
          </Button>
        }
      />

      <Section title="Your plan">
        {(assigned ?? []).length === 0 ? (
          <EmptyState icon={Dumbbell} title="No workouts assigned" description="When your trainer assigns a workout it will appear here." className="py-8" />
        ) : (
          <ul className="space-y-3">
            {assigned!.map((a) => {
              const t = templateById.get(a.template_id);
              if (!t) return null;
              const inProgress = openByAssignment.get(a.id);
              const n = exerciseCount.get(t.id) ?? 0;
              return (
                <li key={a.id} className="flex flex-col gap-3 rounded-xl border bg-white/[0.02] p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{t.name}</span>
                      {inProgress && (
                        <StatusBadge tone="brand" icon="clock">
                          In progress
                        </StatusBadge>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground capitalize">
                      {[t.level, t.goal, `${n} ${n === 1 ? "exercise" : "exercises"}`, t.estimated_minutes ? `${t.estimated_minutes} min` : null].filter(Boolean).join(" · ")}
                    </div>
                    {a.days_of_week.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1" aria-label="Scheduled days">
                        {DAYS.map((d, i) => (
                          <span
                            key={d}
                            className={a.days_of_week.includes(i) ? "rounded-md bg-brand-soft px-1.5 py-0.5 text-[0.7rem] text-brand-highlight" : "rounded-md px-1.5 py-0.5 text-[0.7rem] text-muted-foreground/50"}
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    )}
                    {a.notes && <p className="pt-1 text-sm text-zinc-300">“{a.notes}”</p>}
                    {a.ends_on && <p className="text-xs text-muted-foreground">Until {formatDate(a.ends_on)}</p>}
                  </div>
                  <StartWorkoutButton gymId={gymId} slug={slug} assignedWorkoutId={a.id} label={inProgress ? "Resume" : "Start"} className="sm:shrink-0" />
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Free workout" description="Train on your own and log any exercise from the library.">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Zap className="size-5 text-brand-highlight" />
            {freeOpen ? `You have a free workout in progress since ${formatDateTime(freeOpen.started_at)}.` : "Pick exercises as you go and log each set."}
          </div>
          <StartWorkoutButton gymId={gymId} slug={slug} assignedWorkoutId={null} label={freeOpen ? "Resume" : "Start free workout"} variant="outline" />
        </div>
      </Section>

      <Section title="History">
        {(history ?? []).length === 0 ? (
          <EmptyState icon={History} title="No workouts yet" description="Finished workouts will show up here." className="py-8" />
        ) : (
          <ul className="divide-y">
            {history!.map((h) => {
              const secs = h.completed_at ? Math.round((new Date(h.completed_at).getTime() - new Date(h.started_at).getTime()) / 1000) : null;
              const n = setCount.get(h.id) ?? 0;
              return (
                <li key={h.id}>
                  <Link href={`${base}/session/${h.id}`} className="flex items-center gap-3 py-3 hover:text-brand-highlight">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{h.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {[formatDate(h.completed_at), `${n} ${n === 1 ? "set" : "sets"}`, secs ? formatDuration(secs) : null, h.perceived_effort ? `effort ${h.perceived_effort}/10` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
