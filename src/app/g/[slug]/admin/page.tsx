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
        title={firstName ? `Qué bueno verte, ${firstName}` : "Resumen"}
        description={ctx.membership.role === "trainer" ? "Tus socios y entrenamientos de un vistazo." : `Así viene ${ctx.gym.name}.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`${base}/attendance/kiosk`}>
                <QrCode /> Kiosco de ingreso
              </Link>
            </Button>
            {ctx.can("members.manage") && (
              <Button asChild>
                <Link href={`${base}/members?invite=1`}>
                  <UserPlus /> Invitar socios
                </Link>
              </Button>
            )}
          </>
        }
      />

      {showChecklist && ctx.can("members.manage") && (
        <Section title="Prepará tu gimnasio" description="Tres pasos para dejar GymOS funcionando.">
          <ol className="grid gap-3 md:grid-cols-3">
            {[
              { done: (templatesRes.count ?? 0) > 0, title: "Creá una rutina", text: "Armá una rutina con la biblioteca de ejercicios.", href: `${base}/workouts/new`, icon: Dumbbell },
              { done: memberCount > 0, title: "Invitá a tus socios", text: "Compartí un enlace o código de invitación.", href: `${base}/members?invite=1`, icon: UserPlus },
              { done: (overview?.attendance_30d ?? 0) > 0, title: "Abrí el kiosco de ingreso", text: "Mostrá el QR rotativo en recepción.", href: `${base}/attendance/kiosk`, icon: QrCode },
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
          <StatCard label="Socios activos" value={formatNumber(overview.members_active_membership)} hint={`${formatNumber(overview.new_members_30d)} se sumaron en los últimos 30 días`} icon={Users} tone="brand" />
          <StatCard label="Ingresos de hoy" value={formatNumber(overview.attendance_today)} hint={`${formatNumber(overview.attendance_month)} este mes`} icon={CalendarCheck} />
          <StatCard
            label="Retención a 30 días"
            value={overview.retention_30d === null ? "—" : `${overview.retention_30d}%`}
            hint="Socios con más de 30 días que vinieron en los últimos 30 días"
            icon={TrendingUp}
            tone="success"
          />
          <StatCard
            label="Requieren atención"
            value={formatNumber(overview.members_at_risk + overview.members_follow_up)}
            hint={`Sin visitas hace ${overview.warning_days}+ días`}
            icon={AlertTriangle}
            tone="warning"
          />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {overview ? (
          <Section title="Ingresos diarios" description="Últimos 30 días" actions={<Link href={`${base}/analytics`} className="text-xs text-brand-highlight hover:underline">Estadísticas</Link>}>
            <BarTrend
              ariaLabel="Ingresos diarios de los últimos 30 días"
              unit="ingresos"
              data={overview.daily_attendance.map((d) => ({ label: formatDate(d.date, { month: "short", day: "numeric" }), value: d.visits }))}
            />
          </Section>
        ) : (
          <Section title="Mis socios" description="Socios asignados a vos">
            {activity.length === 0 ? (
              <EmptyState icon={Users} title="Todavía no tenés socios asignados" description="El dueño del gimnasio te puede asignar socios desde la página de Entrenadores." />
            ) : (
              <ul className="divide-y">
                {activity.slice(0, 8).map((m) => (
                  <li key={m.user_id} className="flex items-center justify-between py-2.5">
                    <Link href={`${base}/members/${m.user_id}`}><PersonCell name={m.full_name} src={m.avatar_url} subtitle={m.last_visit ? `Última visita: ${formatDate(m.last_visit)}` : "Todavía sin visitas"} /></Link>
                    <StatusBadge tone={ACTIVITY_META[m.activity].tone}>{ACTIVITY_META[m.activity].label}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        <Section title="Requieren atención" description="Alertas de inactividad según tus reglas" actions={<Link href={`${base}/members?activity=attention`} className="text-xs text-brand-highlight hover:underline">Ver todos</Link>}>
          {needsAttention.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Todos vienen bien" description="Ningún socio superó tus umbrales de inactividad." className="py-8" />
          ) : (
            <ul className="divide-y">
              {needsAttention.map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`${base}/members/${m.user_id}`} className="min-w-0">
                    <PersonCell name={m.full_name} src={m.avatar_url} subtitle={`${m.days_since_activity} días desde su última actividad`} />
                  </Link>
                  <StatusBadge tone={ACTIVITY_META[m.activity].tone}>{ACTIVITY_META[m.activity].label}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Ingresos recientes" actions={<Link href={`${base}/attendance`} className="inline-flex items-center gap-1 text-xs text-brand-highlight hover:underline">Asistencia <ArrowRight className="size-3" /></Link>}>
        {recent.length === 0 ? (
          <EmptyState icon={QrCode} title="Todavía no hay ingresos" description="Abrí el kiosco en recepción: los socios escanean el código QR con el celular para registrar su ingreso." />
        ) : (
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between border-b py-2.5 last:border-0">
                <PersonCell name={names.get(r.member_id)?.full_name ?? "Socio"} src={names.get(r.member_id)?.avatar_url} subtitle={r.method === "qr" ? "Ingreso con QR" : "Registrado por el staff"} />
                <span className="text-xs text-muted-foreground" title={formatTime(r.checked_in_at)}>{formatRelative(r.checked_in_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
