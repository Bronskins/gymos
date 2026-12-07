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

export const metadata: Metadata = { title: "Estadísticas" };

const PERIODS = [30, 90, 365] as const;
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const WEEKDAYS_LONG = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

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
  if (error || !analyticsData || !overviewData) throw new Error("No se pudieron cargar las estadísticas.");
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
    { key: "active", count: o.members_engaged, hint: `vinieron en los últimos ${o.warning_days} días` },
    { key: "at_risk", count: o.members_at_risk, hint: `${o.warning_days}–${o.alert_days - 1} días sin venir` },
    { key: "follow_up", count: o.members_follow_up, hint: `${o.alert_days}+ días sin venir` },
  ] as const;
  const visitsPerVisitor = a.unique_visitors ? a.visits / a.unique_visitors : null;
  const redemptionsTotal = a.redemptions.pending + a.redemptions.approved + a.redemptions.fulfilled + a.redemptions.rejected;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Estadísticas"
        description={`Actividad registrada entre el ${formatDate(a.from)} y el ${formatDate(a.to)}. Sin estimaciones ni proyecciones.`}
        actions={
          <nav aria-label="Período" className="flex rounded-lg border bg-white/[0.02] p-0.5">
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
                {p === 365 ? "12 meses" : `${p} días`}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Ingresos" value={formatNumber(a.visits)} hint={`${formatNumber(a.visits / a.days, { maximumFractionDigits: 1 })} por día en promedio`} icon={CalendarCheck} tone="brand" />
        <StatCard
          label="Socios que vinieron"
          value={formatNumber(a.unique_visitors)}
          hint={visitsPerVisitor ? `${formatNumber(visitsPerVisitor, { maximumFractionDigits: 1 })} visitas por socio en promedio` : "Sin visitas en este período"}
          icon={Users}
        />
        <StatCard label="Entrenamientos registrados" value={formatNumber(a.workouts)} hint="Terminados en la app de socios" icon={Dumbbell} />
        <StatCard label="Socios nuevos" value={formatNumber(a.new_members)} hint={`${formatNumber(activeMembers)} membresías activas hoy`} icon={UserPlus} tone="success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Section title="Ingresos por semana" description="Últimas 12 semanas, de lunes a domingo">
          <BarTrend
            ariaLabel="Ingresos por semana en las últimas 12 semanas"
            unit="ingresos"
            data={a.weekly.map((w) => ({
              label: formatDate(w.week, { month: "short", day: "numeric" }),
              tooltipLabel: `Semana del ${formatDate(w.week, { month: "short", day: "numeric" })} · ${formatNumber(w.visitors)} socios`,
              value: w.visits,
            }))}
          />
        </Section>

        <Section title="Actividad de los socios" description="Membresías activas, según los días desde la última visita">
          {activeMembers === 0 ? (
            <EmptyState icon={Users} title="Todavía no hay socios activos" className="py-8" />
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
                <span className="tabular font-medium text-foreground">{o.retention_30d === null ? "—" : `${o.retention_30d}%`}</span> de los socios que se sumaron
                hace más de 30 días vinieron en los últimos 30 días.{" "}
                <Link href={`/g/${slug}/admin/members?activity=attention`} className="text-brand-highlight hover:underline">
                  Ver quiénes requieren atención
                </Link>
              </p>
            </div>
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Días con más ingresos"
          description={peakDay?.visits ? `El ${WEEKDAYS_LONG[peakDay.dow - 1].toLowerCase()} es el día con más ingresos en este período` : "Ingresos por día de la semana"}
        >
          <BarTrend
            ariaLabel="Ingresos por día de la semana"
            unit="ingresos"
            height={200}
            data={a.by_weekday.map((d) => ({ label: WEEKDAYS[d.dow - 1], tooltipLabel: WEEKDAYS_LONG[d.dow - 1], value: d.visits }))}
          />
        </Section>
        <Section
          title="Horarios con más ingresos"
          description={peakHour?.visits ? `La mayoría de los ingresos son entre las ${hourLabel(peakHour.hour)} y las ${hourLabel((peakHour.hour + 1) % 24)} (${ctx.gym.timezone})` : `Ingresos por hora (${ctx.gym.timezone})`}
        >
          <BarTrend
            ariaLabel="Ingresos por hora del día"
            unit="ingresos"
            height={200}
            data={a.by_hour
              .filter((h) => h.hour >= hourFrom && h.hour <= hourTo)
              .map((h) => ({ label: String(h.hour), tooltipLabel: `${hourLabel(h.hour)}–${hourLabel((h.hour + 1) % 24)}`, value: h.visits }))}
          />
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Entrenamientos por semana" description="Sesiones terminadas, últimas 12 semanas" className="xl:col-span-2">
          <BarTrend
            ariaLabel="Entrenamientos terminados por semana en las últimas 12 semanas"
            unit="entrenamientos"
            height={200}
            data={a.weekly.map((w) => ({ label: formatDate(w.week, { month: "short", day: "numeric" }), tooltipLabel: `Semana del ${formatDate(w.week, { month: "short", day: "numeric" })}`, value: w.workouts }))}
          />
        </Section>
        <Section title="Socios nuevos" description="Altas por semana, últimas 12 semanas">
          <BarTrend
            ariaLabel="Socios nuevos por semana en las últimas 12 semanas"
            unit="socios nuevos"
            height={200}
            data={o.weekly_signups.map((w) => ({ label: formatDate(w.week, { month: "short", day: "numeric" }), tooltipLabel: `Semana del ${formatDate(w.week, { month: "short", day: "numeric" })}`, value: w.signups }))}
          />
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Participación" description="Puntos, premios y desafíos en este período">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            {[
              { icon: Coins, label: "Puntos ganados", value: a.points.earned, hint: "por actividad y desafíos" },
              { icon: Gift, label: "Puntos canjeados", value: a.points.spent, hint: "en premios, descontando devoluciones" },
              { icon: Coins, label: "Ajustes del staff", value: a.points.adjusted, hint: "cambios manuales netos" },
              { icon: Gift, label: "Pedidos de premios", value: redemptionsTotal, hint: `${formatNumber(a.redemptions.pending + a.redemptions.approved)} todavía abiertos` },
              { icon: Trophy, label: "Inscripciones a desafíos", value: a.challenges.joins, hint: `${formatNumber(a.challenges.running)} en curso` },
              { icon: Trophy, label: "Desafíos completados", value: a.challenges.completions, hint: "por socios individuales" },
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

        <Section title="Socios que más vienen" description="Ingresos en este período">
          {a.top_visitors.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No hubo ingresos en este período" className="py-8" />
          ) : (
            <ol className="divide-y">
              {a.top_visitors.map((v, i) => (
                <li key={v.member_id} className="flex items-center gap-3 py-2">
                  <span className="tabular w-5 text-center text-sm text-muted-foreground">{i + 1}</span>
                  <Link href={`/g/${slug}/admin/members/${v.member_id}`} className="min-w-0 flex-1">
                    <PersonCell name={v.full_name} src={v.avatar_url} />
                  </Link>
                  <span className="tabular text-sm font-medium">
                    {formatNumber(v.visits)} <span className="text-xs font-normal text-muted-foreground">visitas</span>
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
