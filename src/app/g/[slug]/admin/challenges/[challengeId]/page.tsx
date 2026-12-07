import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import { challengePhase, METRIC_OPTIONS, PHASE_META } from "@/features/engagement/challenge-phase";
import { ChallengeDialog, ProgressEditor } from "@/features/engagement/components/challenge-admin";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatNumber, formatRelative, localDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Desafío" };

export default async function AdminChallengePage({ params }: { params: Promise<{ slug: string; challengeId: string }> }) {
  const { slug, challengeId } = await params;
  const ctx = await requireGym(slug, { permission: "challenges.manage" });
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const today = localDate(ctx.gym.timezone);

  if (!/^[0-9a-f-]{36}$/i.test(challengeId)) notFound();
  const [{ data: challenge }, { data: participants }] = await Promise.all([
    supabase
      .from("challenges")
      .select("id, title, description, scope, metric, target_value, starts_on, ends_on, points_reward, is_published, completed_at")
      .eq("gym_id", gymId)
      .eq("id", challengeId)
      .maybeSingle(),
    supabase
      .from("challenge_participants")
      .select("id, member_id, progress, completed_at, joined_at")
      .eq("gym_id", gymId)
      .eq("challenge_id", challengeId)
      .order("progress", { ascending: false })
      .order("joined_at"),
  ]);
  if (!challenge) notFound();

  const rows = participants ?? [];
  const people = await getProfilesMap(supabase, rows.map((p) => p.member_id));
  const phase = challengePhase(challenge, today);
  const unit = METRIC_OPTIONS[challenge.metric].unit;
  const total = rows.reduce((sum, p) => sum + p.progress, 0);
  const completed = rows.filter((p) => p.completed_at).length;
  const isManual = challenge.metric === "manual";
  const canEditProgress = isManual && !(challenge.scope === "group" && challenge.completed_at);

  return (
    <div className="space-y-6">
      <Link href={`/g/${slug}/admin/challenges`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Desafíos
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {challenge.title}
            <StatusBadge tone={PHASE_META[phase].tone}>{challenge.completed_at ? "Meta cumplida" : PHASE_META[phase].label}</StatusBadge>
          </span>
        }
        description={
          <>
            {challenge.scope === "group" ? "Meta grupal" : "Meta individual"} de {formatNumber(challenge.target_value)} {unit} ·{" "}
            {formatDate(challenge.starts_on)} – {formatDate(challenge.ends_on)}
            {challenge.points_reward > 0 && ` · ${formatNumber(challenge.points_reward)} puntos al completarlo`}
          </>
        }
        actions={
          <ChallengeDialog
            gymId={gymId}
            today={today}
            challenge={challenge}
            lockGoal={rows.length > 0}
            trigger={
              <Button variant="outline">
                <Pencil /> Editar
              </Button>
            }
          />
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Participantes" value={formatNumber(rows.length)} icon={Users} tone="brand" />
        {challenge.scope === "group" ? (
          <StatCard label="Total del equipo" value={`${formatNumber(total)}/${formatNumber(challenge.target_value)}`} hint={unit} />
        ) : (
          <StatCard label="Completaron" value={formatNumber(completed)} hint={rows.length ? `${Math.round((completed / rows.length) * 100)}% de los participantes` : undefined} tone="success" />
        )}
        <StatCard label="Seguimiento" value={isManual ? "Manual" : "Automático"} hint={METRIC_OPTIONS[challenge.metric].label} />
      </div>

      {challenge.description && <p className="max-w-3xl text-sm whitespace-pre-line text-zinc-300">{challenge.description}</p>}

      <Section
        title="Participantes"
        description={
          isManual
            ? "Cargá el progreso de cada socio. Al llegar a la meta se completa el desafío y se otorgan los puntos."
            : "El progreso se actualiza solo cuando los socios registran su ingreso o terminan entrenamientos."
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Todavía no se sumó nadie"
            description={challenge.is_published ? "Los socios se suman desde la pestaña Desafíos de su app." : "Este desafío es un borrador. Publicalo para que los socios se puedan sumar."}
            className="py-8"
          />
        ) : (
          <ul className="divide-y">
            {rows.map((p, i) => {
              const person = people.get(p.member_id);
              const name = person?.full_name ?? "Socio";
              const pct = Math.min(100, Math.round((p.progress / challenge.target_value) * 100));
              return (
                <li key={p.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                  <span className="tabular hidden w-6 text-center text-sm text-muted-foreground sm:block">{i + 1}</span>
                  <Link href={`/g/${slug}/admin/members/${p.member_id}`} className="min-w-0 sm:w-64">
                    <PersonCell name={name} src={person?.avatar_url} subtitle={`Se sumó ${formatRelative(p.joined_at)}`} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    {challenge.scope === "individual" ? (
                      <div className="flex items-center gap-3">
                        <Progress value={pct} className="flex-1" aria-label={`Progreso de ${name}`} />
                        <span className="tabular w-20 text-right text-xs text-muted-foreground">
                          {formatNumber(p.progress)}/{formatNumber(challenge.target_value)}
                        </span>
                      </div>
                    ) : (
                      <span className="tabular text-sm text-muted-foreground">
                        {formatNumber(p.progress)} {unit} aportados
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {p.completed_at ? (
                      <StatusBadge tone="success">Completado</StatusBadge>
                    ) : canEditProgress ? (
                      <ProgressEditor gymId={gymId} participantId={p.id} progress={p.progress} label={name} />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
