import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, ChevronLeft, Coins, Dumbbell, Flame, ListChecks, Mail, Phone, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LineTrend } from "@/components/charts/charts";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { MEMBERSHIP_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { recordManualCheckIn, unassignTrainer } from "@/features/members/actions";
import { AdjustPointsDialog, MembershipEditor, TrainerPicker } from "@/features/members/components/member-controls";
import { getProfilesMap } from "@/features/shared/queries";
import { unassignWorkout } from "@/features/workouts/actions";
import { AssignDialog } from "@/features/workouts/components/assign-dialog";
import { ROLE_LABELS, canManageTraining } from "@/lib/auth/permissions";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatDateTime, formatNumber, isWithinDays } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Socio" };

export default async function MemberDetailPage({ params }: { params: Promise<{ slug: string; memberId: string }> }) {
  const { slug, memberId } = await params;
  const ctx = await requireGym(slug, { staff: true });
  const supabase = await createClient();
  const gymId = ctx.gym.id;

  // RLS decides visibility: managers see everyone, trainers only their assigned members.
  const { data: membership } = await supabase.from("gym_memberships").select("*").eq("gym_id", gymId).eq("user_id", memberId).maybeSingle();
  if (!membership || membership.role !== "member") notFound();

  const [
    { data: profile },
    { data: details },
    { data: attendance },
    { data: sessions },
    { data: metrics },
    { data: balance },
    { data: trainerLinks },
    { data: staff },
    { data: assigned },
    { data: templates },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", memberId).maybeSingle(),
    supabase.from("profile_details").select("*").eq("user_id", memberId).maybeSingle(),
    supabase.from("attendance_records").select("id, checked_in_at, method").eq("gym_id", gymId).eq("member_id", memberId).order("checked_in_at", { ascending: false }).limit(60),
    supabase.from("workout_sessions").select("id, title, status, started_at, completed_at, perceived_effort").eq("gym_id", gymId).eq("member_id", memberId).order("started_at", { ascending: false }).limit(10),
    supabase.from("body_metrics").select("recorded_on, weight_kg").eq("gym_id", gymId).eq("member_id", memberId).not("weight_kg", "is", null).order("recorded_on").limit(60),
    supabase.from("member_point_balances").select("balance, lifetime_earned").eq("gym_id", gymId).eq("member_id", memberId).maybeSingle(),
    supabase.from("trainer_assignments").select("trainer_id").eq("gym_id", gymId).eq("member_id", memberId),
    ctx.can("trainers.manage")
      ? supabase.from("gym_memberships").select("user_id, role").eq("gym_id", gymId).in("role", ["trainer", "admin", "owner"]).eq("status", "active")
      : Promise.resolve({ data: [] as { user_id: string; role: string }[] }),
    supabase.from("assigned_workouts").select("id, template_id, starts_on, ends_on").eq("gym_id", gymId).eq("member_id", memberId).eq("status", "active"),
    canManageTraining(ctx.membership)
      ? supabase.from("workout_templates").select("id, name").eq("gym_id", gymId).eq("is_archived", false).order("name")
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);

  const trainerIds = (trainerLinks ?? []).map((t) => t.trainer_id);
  const names = await getProfilesMap(supabase, [...trainerIds, ...(staff ?? []).map((s) => s.user_id)]);
  const templateNames = new Map((templates ?? []).map((t) => [t.id, t.name]));
  const missingTemplateIds = (assigned ?? []).map((a) => a.template_id).filter((id) => !templateNames.has(id));
  if (missingTemplateIds.length) {
    const { data } = await supabase.from("workout_templates").select("id, name").in("id", missingTemplateIds);
    (data ?? []).forEach((t) => templateNames.set(t.id, t.name));
  }
  const visits30 = (attendance ?? []).filter((a) => isWithinDays(a.checked_in_at, 30)).length;
  const name = profile?.full_name ?? "Socio";
  const statusMeta = MEMBERSHIP_STATUS_META[membership.status];
  const base = `/g/${slug}/admin`;

  return (
    <div className="space-y-8">
      <Link href={`${base}/members`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Socios
      </Link>

      <div className="gymos-hero flex flex-col gap-5 rounded-3xl border p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <UserAvatar name={name} src={profile?.avatar_url} className="size-16 text-lg" />
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
              <span>Socio desde el {formatDate(membership.joined_at)}</span>
              {details?.email && (
                <a href={`mailto:${details.email}`} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Mail className="size-3.5" /> {details.email}
                </a>
              )}
              {details?.phone && (
                <a href={`tel:${details.phone}`} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Phone className="size-3.5" /> {details.phone}
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {ctx.can("attendance.manage") && (
            <ActionButton action={recordManualCheckIn} payload={{ gymId, memberId }} size="default">
              <CalendarCheck /> Registrar ingreso
            </ActionButton>
          )}
          {ctx.can("rewards.manage") && <AdjustPointsDialog gymId={gymId} memberId={memberId} memberName={name} />}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Visitas (30 días)" value={visits30} icon={CalendarCheck} tone="brand" />
        <StatCard label="Última visita" value={attendance?.[0] ? formatDate(attendance[0].checked_in_at, { month: "short", day: "numeric" }) : "—"} icon={Flame} />
        <StatCard label="Entrenamientos registrados" value={(sessions ?? []).filter((s) => s.status === "completed").length} hint="Últimas 10 sesiones" icon={Dumbbell} />
        <StatCard label="Saldo de puntos" value={balance ? formatNumber(balance.balance) : "—"} hint={balance ? `${formatNumber(balance.lifetime_earned)} ganados en total` : undefined} icon={Coins} tone="success" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Section
            title="Rutinas asignadas"
            actions={
              canManageTraining(ctx.membership) && (templates ?? []).length > 0 ? (
                <AssignDialog
                  gymId={gymId}
                  fixedMemberId={memberId}
                  templates={(templates ?? []).map((t) => ({ id: t.id, name: t.name }))}
                  trigger={<Button size="sm"><ListChecks /> Asignar</Button>}
                />
              ) : undefined
            }
          >
            {(assigned ?? []).length === 0 ? (
              <EmptyState icon={ListChecks} title="Sin rutinas asignadas" description="Asigná una rutina para que le aparezca en la app." className="py-8" />
            ) : (
              <ul className="divide-y">
                {assigned!.map((a) => (
                  <li key={a.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="text-sm font-medium">{templateNames.get(a.template_id) ?? "Rutina"}</div>
                      <div className="text-xs text-muted-foreground">Desde el {formatDate(a.starts_on)}{a.ends_on ? ` hasta el ${formatDate(a.ends_on)}` : ""}</div>
                    </div>
                    {canManageTraining(ctx.membership) && (
                      <ActionButton action={unassignWorkout} payload={{ gymId, id: a.id }} variant="ghost">Quitar</ActionButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Entrenamientos recientes">
            {(sessions ?? []).length === 0 ? (
              <EmptyState icon={Dumbbell} title="Todavía no registró entrenamientos" className="py-8" />
            ) : (
              <ul className="divide-y">
                {sessions!.map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium">{s.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {s.status === "completed" ? `Terminado el ${formatDateTime(s.completed_at)}${s.perceived_effort ? ` · RPE ${s.perceived_effort}` : ""}` : `En curso · ${formatDateTime(s.started_at)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Peso corporal">
            {(metrics ?? []).length < 2 ? (
              <EmptyState icon={Scale} title="Todavía no hay datos suficientes" description="Los socios registran su peso desde la pestaña Progreso de la app." className="py-8" />
            ) : (
              <LineTrend ariaLabel={`Peso corporal de ${name} en el tiempo`} unit="kg" data={metrics!.map((m) => ({ label: formatDate(m.recorded_on, { month: "short", day: "numeric" }), value: m.weight_kg }))} />
            )}
          </Section>
        </div>

        <div className="space-y-6">
          {ctx.can("members.manage") && (
            <Section title="Membresía">
              <MembershipEditor gymId={gymId} userId={memberId} status={membership.status} notes={membership.notes} />
            </Section>
          )}
          <Section title="Entrenadores">
            <ul className="mb-4 space-y-2">
              {trainerIds.length === 0 && <li className="text-sm text-muted-foreground">Sin entrenador asignado.</li>}
              {trainerIds.map((id) => (
                <li key={id} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm">
                    <UserAvatar name={names.get(id)?.full_name} src={names.get(id)?.avatar_url} className="size-7" /> {names.get(id)?.full_name ?? "Entrenador"}
                  </span>
                  {ctx.can("trainers.manage") && (
                    <ActionButton action={unassignTrainer} payload={{ gymId, trainerId: id, memberId }} variant="ghost">Quitar</ActionButton>
                  )}
                </li>
              ))}
            </ul>
            {ctx.can("trainers.manage") && (
              <TrainerPicker
                gymId={gymId}
                memberId={memberId}
                trainers={(staff ?? []).filter((s) => !trainerIds.includes(s.user_id)).map((s) => ({ id: s.user_id, name: `${names.get(s.user_id)?.full_name ?? "Staff"}${s.role !== "trainer" ? ` (${ROLE_LABELS[s.role as keyof typeof ROLE_LABELS]?.toLowerCase() ?? s.role})` : ""}` }))}
              />
            )}
          </Section>
          <Section title="Perfil">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <dt className="text-muted-foreground">Objetivos</dt>
              <dd>{details?.fitness_goals || "—"}</dd>
              <dt className="text-muted-foreground">Altura</dt>
              <dd>{details?.height_cm ? `${details.height_cm} cm` : "—"}</dd>
              <dt className="text-muted-foreground">Fecha de nacimiento</dt>
              <dd>{formatDate(details?.birth_date)}</dd>
            </dl>
          </Section>
          <Section title="Asistencia" description={`Últimos ${attendance?.length ?? 0} ingresos`}>
            {(attendance ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay ingresos.</p>
            ) : (
              <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
                {attendance!.slice(0, 30).map((a) => (
                  <li key={a.id} className="flex justify-between">
                    <span>{formatDateTime(a.checked_in_at)}</span>
                    <span className="text-xs text-muted-foreground">{a.method === "qr" ? "QR" : "Staff"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
