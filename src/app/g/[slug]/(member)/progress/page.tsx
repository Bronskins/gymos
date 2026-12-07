import type { Metadata } from "next";
import { CalendarCheck, Dumbbell, Flame, Medal, Ruler, Scale, Target, Trash2 } from "lucide-react";
import { BarTrend, LineTrend } from "@/components/charts/charts";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { deleteBodyMetric } from "@/features/progress/actions";
import { BodyMetricDialog, GoalList, NewGoalDialog } from "@/features/progress/components/progress-forms";
import { metricSummary } from "@/features/progress/metrics";
import type { MyGymStats } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatDuration, formatNumber, localDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Progress" };

type MyProgress = {
  weeks: { week: string; visits: number; workouts: number }[];
  records: { exercise_id: string; exercise_name: string; weight_kg: number | null; reps: number | null; duration_seconds: number | null; achieved_at: string }[];
};

export default async function ProgressPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const gymId = ctx.gym.id;

  const [{ data: progressRaw }, { data: statsRaw }, { data: metrics }, { data: goals }] = await Promise.all([
    supabase.rpc("my_progress", { p_gym: gymId, p_weeks: 12 }),
    supabase.rpc("my_gym_stats", { p_gym: gymId }),
    supabase
      .from("body_metrics")
      .select("id, recorded_on, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, arm_cm, thigh_cm, notes")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .order("recorded_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("member_goals")
      .select("id, title, target_value, unit, due_on, status")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .order("created_at", { ascending: false }),
  ]);
  const progress = progressRaw as MyProgress | null;
  const stats = statsRaw as MyGymStats | null;
  const today = stats?.today ?? localDate(ctx.gym.timezone);

  const weeks = progress?.weeks ?? [];
  const visitsSeries = weeks.map((w) => ({
    label: formatDate(w.week, { month: "short", day: "numeric" }),
    tooltipLabel: `Week of ${formatDate(w.week)}`,
    value: w.visits,
  }));
  const workoutsSeries = weeks.map((w) => ({
    label: formatDate(w.week, { month: "short", day: "numeric" }),
    tooltipLabel: `Week of ${formatDate(w.week)}`,
    value: w.workouts,
  }));
  const weights = (metrics ?? []).filter((m) => m.weight_kg !== null).reverse();
  const weightSeries = weights.map((m) => ({ label: formatDate(m.recorded_on, { month: "short", day: "numeric" }), tooltipLabel: formatDate(m.recorded_on), value: m.weight_kg }));
  const latestWeight = weights.at(-1)?.weight_kg ?? null;
  const firstWeight = weights[0]?.weight_kg ?? null;
  const weightChange = latestWeight !== null && firstWeight !== null && weights.length > 1 ? latestWeight - firstWeight : null;
  const sortedGoals = [...(goals ?? [])].sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active"));

  return (
    <div className="space-y-6">
      <PageHeader title="Progress" description="Your attendance, strength and body measurements over time." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total visits" value={formatNumber(stats?.visits_total ?? 0)} icon={CalendarCheck} tone="brand" />
        <StatCard label="Workouts completed" value={formatNumber(stats?.workouts_total ?? 0)} icon={Dumbbell} />
        <StatCard label="Week streak" value={formatNumber(stats?.week_streak ?? 0)} icon={Flame} tone="warning" />
        <StatCard
          label="Weight"
          value={latestWeight !== null ? `${formatNumber(latestWeight)} kg` : "—"}
          hint={weightChange !== null ? `${weightChange > 0 ? "+" : ""}${formatNumber(weightChange, { maximumFractionDigits: 1 })} kg since ${formatDate(weights[0].recorded_on)}` : undefined}
          icon={Scale}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Gym visits" description="Check-ins per week, last 12 weeks">
          {weeks.some((w) => w.visits > 0) ? (
            <BarTrend data={visitsSeries} unit="visits" ariaLabel="Gym visits per week over the last 12 weeks" />
          ) : (
            <EmptyState icon={CalendarCheck} title="No visits yet" description="Check in at reception to start tracking." className="py-8" />
          )}
        </Section>
        <Section title="Workouts" description="Completed workouts per week, last 12 weeks">
          {weeks.some((w) => w.workouts > 0) ? (
            <BarTrend data={workoutsSeries} unit="workouts" ariaLabel="Completed workouts per week over the last 12 weeks" />
          ) : (
            <EmptyState icon={Dumbbell} title="No workouts yet" description="Finish a workout to see it here." className="py-8" />
          )}
        </Section>
      </div>

      <Section title="Personal records" description="Your best logged set for each exercise">
        {(progress?.records ?? []).length === 0 ? (
          <EmptyState icon={Medal} title="No records yet" description="Log sets in your workouts and your bests will show up here." className="py-8" />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {progress!.records.map((r) => (
              <li key={r.exercise_id} className="rounded-xl border bg-white/[0.02] p-4">
                <div className="truncate text-sm font-medium">{r.exercise_name}</div>
                <div className="tabular mt-1 text-xl font-semibold">
                  {r.weight_kg !== null && r.weight_kg > 0
                    ? `${formatNumber(r.weight_kg)} kg${r.reps !== null ? ` × ${r.reps}` : ""}`
                    : r.reps !== null
                      ? `${r.reps} reps`
                      : formatDuration(r.duration_seconds)}
                </div>
                <div className="text-xs text-muted-foreground">{formatDate(r.achieved_at)}</div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Body measurements" actions={<BodyMetricDialog gymId={gymId} today={today} />}>
          {(metrics ?? []).length === 0 ? (
            <EmptyState icon={Ruler} title="No measurements yet" description="Log your weight or measurements to track changes over time." className="py-8" />
          ) : (
            <div className="space-y-5">
              {weightSeries.length > 1 && <LineTrend data={weightSeries} unit="kg" height={180} ariaLabel="Body weight over time" />}
              <ul className="divide-y">
                {metrics!.slice(0, 8).map((m) => (
                  <li key={m.id} className="flex items-start gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-muted-foreground">{formatDate(m.recorded_on)}</div>
                      <div className="text-sm">{metricSummary(m)}</div>
                      {m.notes && <div className="text-xs text-muted-foreground">{m.notes}</div>}
                    </div>
                    <ActionButton
                      action={deleteBodyMetric}
                      payload={{ gymId, id: m.id }}
                      variant="ghost"
                      size="icon-sm"
                      confirm={{ title: "Delete this entry?", description: `Measurements from ${formatDate(m.recorded_on)} will be removed.`, destructive: true }}
                      confirmLabel="Delete"
                    >
                      <Trash2 />
                      <span className="sr-only">Delete entry</span>
                    </ActionButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        <Section title="Goals" actions={<NewGoalDialog gymId={gymId} />}>
          {sortedGoals.length === 0 ? (
            <EmptyState icon={Target} title="No goals yet" description="Set a goal to stay focused, like “Squat 100 kg” or “Train 3× a week”." className="py-8" />
          ) : (
            <GoalList gymId={gymId} goals={sortedGoals} />
          )}
        </Section>
      </div>
    </div>
  );
}
