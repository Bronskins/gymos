import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, QrCode, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BarTrend } from "@/components/charts/charts";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { PersonCell } from "@/components/shared/user-avatar";
import { ManualCheckIn } from "@/features/attendance/components/manual-checkin";
import { removeCheckIn } from "@/features/members/actions";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatTime, localDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { staff: true });
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const today = localDate(ctx.gym.timezone);
  const from = new Date(`${today}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 29);
  const since = from.toISOString().slice(0, 10);
  const canManage = ctx.can("attendance.manage");

  const [{ data: records }, { data: members }] = await Promise.all([
    supabase.from("attendance_records").select("id, member_id, checked_in_at, local_date, method").eq("gym_id", gymId).gte("local_date", since).order("checked_in_at", { ascending: false }).limit(2000),
    canManage ? supabase.rpc("member_activity", { p_gym: gymId }) : Promise.resolve({ data: [] }),
  ]);
  const all = records ?? [];
  const todays = all.filter((r) => r.local_date === today);
  const names = await getProfilesMap(supabase, todays.map((r) => r.member_id));

  const perDay = new Map<string, number>();
  for (let i = 0; i < 30; i++) {
    const d = new Date(from);
    d.setUTCDate(from.getUTCDate() + i);
    perDay.set(d.toISOString().slice(0, 10), 0);
  }
  all.forEach((r) => perDay.set(r.local_date, (perDay.get(r.local_date) ?? 0) + 1));
  const uniqueMembers = new Set(all.map((r) => r.member_id)).size;
  const busiest = [...perDay.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Attendance"
        description="Check-ins are recorded once per member per day in your gym's timezone."
        actions={
          <Button asChild>
            <Link href={`/g/${slug}/kiosk`}>
              <QrCode /> Open kiosk
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Today" value={todays.length} icon={CalendarCheck} tone="brand" />
        <StatCard label="Last 30 days" value={all.length} />
        <StatCard label="Unique members (30d)" value={uniqueMembers} />
        <StatCard label="Busiest day" value={busiest && busiest[1] > 0 ? busiest[1] : "—"} hint={busiest && busiest[1] > 0 ? formatDate(busiest[0], { weekday: "short", month: "short", day: "numeric" }) : undefined} />
      </div>

      <Section title="Daily check-ins" description="Last 30 days">
        <BarTrend
          ariaLabel="Daily check-ins over the last 30 days"
          unit="check-ins"
          data={[...perDay.entries()].map(([d, v]) => ({ label: formatDate(d, { month: "short", day: "numeric" }), tooltipLabel: formatDate(d, { weekday: "long", month: "long", day: "numeric" }), value: v }))}
        />
      </Section>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
        {canManage && (
          <Section title="Manual check-in" description="For members who can't scan the QR code.">
            <ManualCheckIn
              gymId={gymId}
              members={(members ?? []).filter((m) => m.status === "active").map((m) => ({ id: m.user_id, name: m.full_name, avatarUrl: m.avatar_url }))}
              checkedInIds={todays.map((r) => r.member_id)}
            />
          </Section>
        )}
        <Section title="Today's check-ins" description={formatDate(today, { weekday: "long", month: "long", day: "numeric" })}>
          {todays.length === 0 ? (
            <EmptyState icon={QrCode} title="No check-ins yet today" description="Open the kiosk on a tablet or screen at reception." className="py-8" />
          ) : (
            <ul className="divide-y">
              {todays.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <PersonCell name={names.get(r.member_id)?.full_name ?? "Member"} src={names.get(r.member_id)?.avatar_url} subtitle={`${formatTime(r.checked_in_at)} · ${r.method === "qr" ? "QR" : "Staff"}`} />
                  {canManage && (
                    <ActionButton
                      action={removeCheckIn}
                      payload={{ gymId, attendanceId: r.id }}
                      variant="ghost"
                      size="icon-sm"
                      confirm={{ title: "Remove this check-in?", description: "The attendance points are reversed in the member's ledger.", destructive: true }}
                      confirmLabel="Remove"
                    >
                      <Trash2 />
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
