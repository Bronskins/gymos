import type { Metadata } from "next";
import Link from "next/link";
import { CalendarRange, ChevronRight, Pencil, Trash2, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { deleteChallenge } from "@/features/engagement/admin-actions";
import { ChallengeDialog } from "@/features/engagement/components/challenge-admin";
import { challengePhase, METRIC_OPTIONS, PHASE_META, type ChallengePhase } from "@/features/engagement/challenge-phase";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatNumber, localDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Desafíos" };

const ORDER: ChallengePhase[] = ["running", "upcoming", "draft", "ended"];

export default async function AdminChallengesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { permission: "challenges.manage" });
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const today = localDate(ctx.gym.timezone);

  const [{ data: challenges }, { data: participants }] = await Promise.all([
    supabase
      .from("challenges")
      .select("id, title, description, scope, metric, target_value, starts_on, ends_on, points_reward, is_published, completed_at")
      .eq("gym_id", gymId)
      .order("ends_on", { ascending: false })
      .limit(200),
    supabase.from("challenge_participants").select("challenge_id, progress, completed_at").eq("gym_id", gymId),
  ]);

  const stats = new Map<string, { joined: number; completed: number; total: number }>();
  for (const p of participants ?? []) {
    const s = stats.get(p.challenge_id) ?? { joined: 0, completed: 0, total: 0 };
    stats.set(p.challenge_id, { joined: s.joined + 1, completed: s.completed + (p.completed_at ? 1 : 0), total: s.total + p.progress });
  }
  const groups = new Map<ChallengePhase, NonNullable<typeof challenges>>();
  for (const c of challenges ?? []) {
    const phase = challengePhase(c, today);
    groups.set(phase, [...(groups.get(phase) ?? []), c]);
  }
  // Running and upcoming read best soonest-first; ended and drafts newest-first.
  groups.get("running")?.reverse();
  groups.get("upcoming")?.reverse();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Desafíos"
        description="Metas que hacen volver a los socios. Las visitas y los entrenamientos se cuentan con la actividad real."
        actions={<ChallengeDialog gymId={gymId} today={today} />}
      />

      {(challenges ?? []).length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="Todavía no hay desafíos"
          description="Creá un desafío, como 12 visitas en 30 días, y los socios se van a poder sumar desde la app."
          action={<ChallengeDialog gymId={gymId} today={today} />}
        />
      ) : (
        ORDER.filter((phase) => groups.get(phase)?.length).map((phase) => (
          <section key={phase} className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {PHASE_META[phase].heading} <span className="tabular font-normal">· {groups.get(phase)!.length}</span>
            </h2>
            <ul className="grid gap-3 lg:grid-cols-2">
              {groups.get(phase)!.map((c) => {
                const s = stats.get(c.id) ?? { joined: 0, completed: 0, total: 0 };
                const unit = METRIC_OPTIONS[c.metric].unit;
                const groupPct = c.scope === "group" ? Math.min(100, Math.round((s.total / c.target_value) * 100)) : null;
                return (
                  <li key={c.id} className="gymos-card flex flex-col gap-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{c.title}</h3>
                          <StatusBadge tone={PHASE_META[phase].tone} icon={phase === "upcoming" ? "clock" : phase === "draft" ? "pause" : undefined}>
                            {c.completed_at ? "Meta cumplida" : PHASE_META[phase].label}
                          </StatusBadge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {c.scope === "group" ? "Grupal" : "Individual"} · {formatNumber(c.target_value)} {unit}
                          {c.points_reward > 0 && ` · ${formatNumber(c.points_reward)} pts`}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <ChallengeDialog
                          gymId={gymId}
                          today={today}
                          challenge={c}
                          lockGoal={s.joined > 0}
                          trigger={
                            <Button variant="ghost" size="icon-sm" aria-label={`Editar ${c.title}`}>
                              <Pencil />
                            </Button>
                          }
                        />
                        <ActionButton
                          action={deleteChallenge}
                          payload={{ gymId, challengeId: c.id }}
                          variant="ghost"
                          size="icon-sm"
                          confirm={{
                            title: `¿Eliminar “${c.title}”?`,
                            description:
                              s.joined > 0
                                ? `${s.joined === 1 ? "Se sumó 1 socio" : `Se sumaron ${s.joined} socios`}. Su progreso se elimina; los puntos ya otorgados quedan en su historial.`
                                : "No se puede deshacer.",
                            destructive: true,
                          }}
                          confirmLabel="Eliminar"
                        >
                          <Trash2 />
                          <span className="sr-only">Eliminar {c.title}</span>
                        </ActionButton>
                      </div>
                    </div>

                    {groupPct !== null && (
                      <div>
                        <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
                          <span>Progreso del equipo</span>
                          <span className="tabular">
                            {formatNumber(s.total)}/{formatNumber(c.target_value)}
                          </span>
                        </div>
                        <Progress value={groupPct} aria-label={`Progreso del equipo en ${c.title}`} />
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="flex items-center gap-1.5">
                          <CalendarRange className="size-3.5" /> {formatDate(c.starts_on, { month: "short", day: "numeric" })} –{" "}
                          {formatDate(c.ends_on, { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Users className="size-3.5" /> {formatNumber(s.joined)} participantes
                          {c.scope === "individual" && s.joined > 0 && ` · ${formatNumber(s.completed)} completaron`}
                        </span>
                      </span>
                      <Link href={`/g/${slug}/admin/challenges/${c.id}`} className="inline-flex items-center gap-0.5 text-brand-highlight hover:underline">
                        {c.metric === "manual" ? "Actualizar progreso" : "Participantes"} <ChevronRight className="size-3.5" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
