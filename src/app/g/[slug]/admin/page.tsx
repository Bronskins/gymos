import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, Dumbbell, QrCode, TrendingUp, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BarTrend } from "@/components/charts/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ACTIVITY_META, StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import { getProfilesMap, type GymOverview } from "@/features/shared/queries";
import { canViewAnalytics } from "@/lib/auth/permissions";
import { getCurrentProfile, requireGym } from "@/lib/auth/session";
import { formatDate, formatNumber, formatRelative, formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export default async function AdminOverviewPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { staff: true });
  const supabase = await createClient();
  const base = `/g/${slug}/admin`;
  const showAnalytics = canViewAnalytics(ctx.membership);

  const [profile, overviewRes, activityRes, recentRes, templatesRes] = await Promise.all([
    getCurrentProfile(),
    showAnalytics ? supabase.rpc("gym_overview", { p_gym: ctx.gym.id }) : Promise.resolve({ data: null }),
    supabase.rpc("member_activity", { p_gym: ctx.gym.id }),
    supabase.from("attendance_records").select("id, member_id, checked_in_at, method").eq("gym_id", ctx.gym.id).order("checked_in_at", { ascending: false }).limit(8),
    supabase.from("workout_templates").select("id", { count: "exact", head: true }).eq("gym_id", ctx.gym.id),
  ]);

  const overview = overviewRes.data as GymOverview | null;
  const activity = activityRes.data ?? [];
  const needsAttention = activity.filter((m) => m.activity === "at_risk" || m.activity === "follow_up").sort((a, b) => b.days_since_activity - a.days_since_activity).slice(0, 6);
  const recent = recentRes.data ?? [];
  const names = await getProfilesMap(supabase, recent.map((r) => r.member_id));
  const memberCount = overview?.members_total ?? activity.length;
  const showChecklist = memberCount === 0 || (templatesRes.count ?? 0) === 0;
  const firstName = profile?.full_name.split(" ")[0];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={formatDate(new Date(), { weekday: "long", month: "long", day: "numeric" })}
        title={firstName ? `Good to see you, ${firstName}` : "Overview"}
        description={ctx.membership.role === "trainer" ? "Your members and training at a glance." : `Here's how ${ctx.gym.name} is doing.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`${base}/attendance/kiosk`}>
                <QrCode /> Check-in kiosk
              </Link>
            </Button>
            {ctx.can("members.manage") && (
              <Button asChild>
                <Link href={`${base}/members?invite=1`}>
                  <UserPlus /> Invite members
                </Link>
              </Button>
            )}
          </>
        }
      />

      {showChecklist && ctx.can("members.manage") && (
        <Section title="Get your gym ready" description="Three steps to a working GymOS setup.">
          <ol className="grid gap-3 md:grid-cols-3">
            {[
              { done: (templatesRes.count ?? 0) > 0, title: "Create a workout", text: "Build a routine from the exercise library.", href: `${base}/workouts/new`, icon: Dumbbell },
              { done: memberCount > 0, title: "Invite your members", text: "Share an invite link or code.", href: `${base}/members?invite=1`, icon: UserPlus },
              { done: (overview?.attendance_30d ?? 0) > 0, title: "Open the check-in kiosk", text: "Display the rotating QR at reception.", href: `${base}/attendance/kiosk`, icon: QrCode },
            ].map((step, i) => (
              <li key={step.title}>
                <Link href={step.href} className="flex h-full items-start gap-3 rounded-xl border bg-white/[0.02] p-4 transition-colors hover:border-primary/40">
                  <span className={step.done ? "text-success" : "text-brand-highlight"}>
                    {step.done ? <CheckCircle2 className="size-5" /> : <span className="grid size-5 place-items-center rounded-full border border-current text-[0.7rem]">{i + 1}</span>}
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{step.title}</span>
                    <span className="block text-xs text-muted-foreground">{step.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {overview && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCard label="Active members" value={formatNumber(overview.members_active_membership)} hint={`${formatNumber(overview.new_members_30d)} joined in the last 30 days`} icon={Users} tone="brand" />
          <StatCard label="Check-ins today" value={formatNumber(overview.attendance_today)} hint={`${formatNumber(overview.attendance_month)} this month`} icon={CalendarCheck} />
          <StatCard
            label="30-day retention"
            value={overview.retention_30d === null ? "—" : `${overview.retention_30d}%`}
            hint="Members 30+ days who visited in the last 30 days"
            icon={TrendingUp}
            tone="success"
          />
          <StatCard
            label="Need attention"
            value={formatNumber(overview.members_at_risk + overview.members_follow_up)}
            hint={`No visit in ${overview.warning_days}+ days`}
            icon={AlertTriangle}
            tone="warning"
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {overview ? (
          <Section title="Daily check-ins" description="Last 30 days" actions={<Link href={`${base}/analytics`} className="text-xs text-brand-highlight hover:underline">Analytics</Link>}>
            <BarTrend
              ariaLabel="Daily check-ins over the last 30 days"
              unit="check-ins"
              data={overview.daily_attendance.map((d) => ({ label: formatDate(d.date, { month: "short", day: "numeric" }), value: d.visits }))}
            />
          </Section>
        ) : (
          <Section title="My members" description="Members assigned to you">
            {activity.length === 0 ? (
              <EmptyState icon={Users} title="No members assigned yet" description="The gym owner can assign members to you from the Trainers page." />
            ) : (
              <ul className="divide-y">
                {activity.slice(0, 8).map((m) => (
                  <li key={m.user_id} className="flex items-center justify-between py-2.5">
                    <Link href={`${base}/members/${m.user_id}`}><PersonCell name={m.full_name} src={m.avatar_url} subtitle={m.last_visit ? `Last visit ${formatDate(m.last_visit)}` : "No visits yet"} /></Link>
                    <StatusBadge tone={ACTIVITY_META[m.activity].tone}>{ACTIVITY_META[m.activity].label}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        <Section title="Needs attention" description="Rule-based inactivity flags" actions={<Link href={`${base}/members?activity=attention`} className="text-xs text-brand-highlight hover:underline">View all</Link>}>
          {needsAttention.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Everyone is on track" description="No members have passed your inactivity thresholds." className="py-8" />
          ) : (
            <ul className="divide-y">
              {needsAttention.map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`${base}/members/${m.user_id}`} className="min-w-0">
                    <PersonCell name={m.full_name} src={m.avatar_url} subtitle={`${m.days_since_activity} days since last activity`} />
                  </Link>
                  <StatusBadge tone={ACTIVITY_META[m.activity].tone}>{ACTIVITY_META[m.activity].label}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Recent check-ins" actions={<Link href={`${base}/attendance`} className="inline-flex items-center gap-1 text-xs text-brand-highlight hover:underline">Attendance <ArrowRight className="size-3" /></Link>}>
        {recent.length === 0 ? (
          <EmptyState icon={QrCode} title="No check-ins yet" description="Open the kiosk at reception — members scan the QR code with their phone to check in." />
        ) : (
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between border-b py-2.5 last:border-0">
                <PersonCell name={names.get(r.member_id)?.full_name ?? "Member"} src={names.get(r.member_id)?.avatar_url} subtitle={r.method === "qr" ? "QR check-in" : "Recorded by staff"} />
                <span className="text-xs text-muted-foreground" title={formatTime(r.checked_in_at)}>{formatRelative(r.checked_in_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
