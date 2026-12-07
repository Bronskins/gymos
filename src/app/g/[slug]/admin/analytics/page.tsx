import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Coins, Dumbbell, Gift, Trophy, UserPlus, Users } from "lucide-react";
import { BarTrend } from "@/components/charts/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ACTIVITY_META, StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import type { GymAnalytics, GymOverview } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

const PERIODS = [30, 90, 365] as const;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function hourLabel(h: number) {
  return `${String(h).padStart(2, "0")}:00`;
}

export default async function AnalyticsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ days?: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { anyOf: ["analytics.view", "members.manage"] });
  const { days: daysParam } = await searchParams;
  const days = PERIODS.find((p) => String(p) === daysParam) ?? 90;
  const supabase = await createClient();
  const gymId = ctx.gym.id;

  const [{ data: analyticsData, error }, { data: overviewData }] = await Promise.all([
    supabase.rpc("gym_analytics", { p_gym: gymId, p_days: days }),
    supabase.rpc("gym_overview", { p_gym: gymId }),
  ]);
  if (error || !analyticsData || !overviewData) throw new Error("Analytics could not be loaded.");
  const a = analyticsData as GymAnalytics;
  const o = overviewData as GymOverview;

  const peakDay = a.by_weekday.reduce((best, d) => (d.visits > best.visits ? d : best), a.by_weekday[0]);
  const peakHour = a.by_hour.reduce((best, h) => (h.visits > best.visits ? h : best), a.by_hour[0]);
  // Trim the hour chart to the range the gym is actually used (with one hour of padding).
  const usedHours = a.by_hour.filter((h) => h.visits > 0).map((h) => h.hour);
  const hourFrom = usedHours.length ? Math.max(0, Math.min(...usedHours) - 1) : 6;
  const hourTo = usedHours.length ? Math.min(23, Math.max(...usedHours) + 1) : 22;
  const activeMembers = o.members_active_membership;
  const breakdown = [
    { key: "active", count: o.members_engaged, hint: `visited in the last ${o.warning_days} days` },
    { key: "at_risk", count: o.members_at_risk, hint: `${o.warning_days}–${o.alert_days - 1} days without a visit` },
    { key: "follow_up", count: o.members_follow_up, hint: `${o.alert_days}+ days without a visit` },
  ] as const;
  const visitsPerVisitor = a.unique_visitors ? a.visits / a.unique_visitors : null;
  const redemptionsTotal = a.redemptions.pending + a.redemptions.approved + a.redemptions.fulfilled + a.redemptions.rejected;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Analytics"
        description={`Counts of recorded activity from ${formatDate(a.from)} to ${formatDate(a.to)}. No estimates or projections.`}
        actions={
          <nav aria-label="Period" className="flex rounded-lg border bg-white/[0.02] p-0.5">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={`?days=${p}`}
                aria-current={p === days ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
                  p === days && "bg-white/[0.08] text-foreground",
                )}
              >
                {p === 365 ? "12 months" : `${p} days`}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Check-ins" value={formatNumber(a.visits)} hint={`${formatNumber(a.visits / a.days, { maximumFractionDigits: 1 })} per day on average`} icon={CalendarCheck} tone="brand" />
        <StatCard
          label="Members who visited"
          value={formatNumber(a.unique_visitors)}
          hint={visitsPerVisitor ? `${formatNumber(visitsPerVisitor, { maximumFractionDigits: 1 })} visits each on average` : "No visits in this period"}
          icon={Users}
        />
        <StatCard label="Workouts logged" value={formatNumber(a.workouts)} hint="Completed in the member app" icon={Dumbbell} />
        <StatCard label="New members" value={formatNumber(a.new_members)} hint={`${formatNumber(activeMembers)} active memberships now`} icon={UserPlus} tone="success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Section title="Weekly check-ins" description="Last 12 weeks, Monday to Sunday">
          <BarTrend
            ariaLabel="Check-ins per week over the last 12 weeks"
            unit="check-ins"
            data={a.weekly.map((w) => ({
              label: formatDate(w.week, { month: "short", day: "numeric" }),
              tooltipLabel: `Week of ${formatDate(w.week, { month: "short", day: "numeric" })} · ${formatNumber(w.visitors)} members`,
              value: w.visits,
            }))}
          />
        </Section>

        <Section title="Member activity" description="Active memberships, by days since last visit">
          {activeMembers === 0 ? (
            <EmptyState icon={Users} title="No active members yet" className="py-8" />
          ) : (
            <div className="space-y-5">
              <ul className="space-y-4">
                {breakdown.map((b) => {
                  const meta = ACTIVITY_META[b.key];
                  const pct = Math.round((b.count / activeMembers) * 100);
                  return (
                    <li key={b.key}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2">
                          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                          <span className="text-xs text-muted-foreground">{b.hint}</span>
                        </span>
                        <span className="tabular font-medium">
                          {formatNumber(b.count)} <span className="text-xs font-normal text-muted-foreground">· {pct}%</span>
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="border-t pt-4 text-sm text-muted-foreground">
                <span className="tabular font-medium text-foreground">{o.retention_30d === null ? "—" : `${o.retention_30d}%`}</span> of members who joined
                30+ days ago visited in the last 30 days.{" "}
                <Link href={`/g/${slug}/admin/members?activity=attention`} className="text-brand-highlight hover:underline">
                  See who needs attention
                </Link>
              </p>
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Busiest days"
          description={peakDay?.visits ? `${WEEKDAYS_LONG[peakDay.dow - 1]} is the busiest day in this period` : "Check-ins by day of the week"}
        >
          <BarTrend
            ariaLabel="Check-ins by day of the week"
            unit="check-ins"
            height={200}
            data={a.by_weekday.map((d) => ({ label: WEEKDAYS[d.dow - 1], tooltipLabel: WEEKDAYS_LONG[d.dow - 1], value: d.visits }))}
          />
        </Section>
        <Section
          title="Busiest hours"
          description={peakHour?.visits ? `Most check-ins happen between ${hourLabel(peakHour.hour)} and ${hourLabel((peakHour.hour + 1) % 24)} (${ctx.gym.timezone})` : `Check-ins by hour (${ctx.gym.timezone})`}
        >
          <BarTrend
            ariaLabel="Check-ins by hour of the day"
            unit="check-ins"
            height={200}
            data={a.by_hour
              .filter((h) => h.hour >= hourFrom && h.hour <= hourTo)
              .map((h) => ({ label: String(h.hour), tooltipLabel: `${hourLabel(h.hour)}–${hourLabel((h.hour + 1) % 24)}`, value: h.visits }))}
          />
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Weekly workouts" description="Completed sessions, last 12 weeks" className="xl:col-span-2">
          <BarTrend
            ariaLabel="Completed workouts per week over the last 12 weeks"
            unit="workouts"
            height={200}
            data={a.weekly.map((w) => ({ label: formatDate(w.week, { month: "short", day: "numeric" }), tooltipLabel: `Week of ${formatDate(w.week, { month: "short", day: "numeric" })}`, value: w.workouts }))}
          />
        </Section>
        <Section title="New members" description="Sign-ups per week, last 12 weeks">
          <BarTrend
            ariaLabel="New members per week over the last 12 weeks"
            unit="new members"
            height={200}
            data={o.weekly_signups.map((w) => ({ label: formatDate(w.week, { month: "short", day: "numeric" }), tooltipLabel: `Week of ${formatDate(w.week, { month: "short", day: "numeric" })}`, value: w.signups }))}
          />
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Engagement" description="Points, rewards and challenges in this period">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            {[
              { icon: Coins, label: "Points earned", value: a.points.earned, hint: "from activity and challenges" },
              { icon: Gift, label: "Points spent", value: a.points.spent, hint: "on rewards, net of refunds" },
              { icon: Coins, label: "Staff adjustments", value: a.points.adjusted, hint: "net manual changes" },
              { icon: Gift, label: "Reward requests", value: redemptionsTotal, hint: `${formatNumber(a.redemptions.pending + a.redemptions.approved)} still open` },
              { icon: Trophy, label: "Challenge joins", value: a.challenges.joins, hint: `${formatNumber(a.challenges.running)} running now` },
              { icon: Trophy, label: "Challenges completed", value: a.challenges.completions, hint: "by individual members" },
            ].map((item) => (
              <div key={item.label}>
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <item.icon className="size-3.5" aria-hidden /> {item.label}
                </dt>
                <dd className="tabular mt-1 text-xl font-semibold">{formatNumber(item.value)}</dd>
                <dd className="text-xs text-muted-foreground">{item.hint}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Most frequent visitors" description="Check-ins in this period">
          {a.top_visitors.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No check-ins in this period" className="py-8" />
          ) : (
            <ol className="divide-y">
              {a.top_visitors.map((v, i) => (
                <li key={v.member_id} className="flex items-center gap-3 py-2">
                  <span className="tabular w-5 text-center text-sm text-muted-foreground">{i + 1}</span>
                  <Link href={`/g/${slug}/admin/members/${v.member_id}`} className="min-w-0 flex-1">
                    <PersonCell name={v.full_name} src={v.avatar_url} />
                  </Link>
                  <span className="tabular text-sm font-medium">
                    {formatNumber(v.visits)} <span className="text-xs font-normal text-muted-foreground">visits</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
    </div>
  );
}
