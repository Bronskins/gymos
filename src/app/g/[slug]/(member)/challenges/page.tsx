import type { Metadata } from "next";
import { Coins, Crown, Gift, History, Trophy, Users } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { joinChallenge, leaveChallenge, redeemReward } from "@/features/engagement/actions";
import { POINT_EVENT_LABELS } from "@/features/points/labels";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatNumber, formatRelative, localDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Desafíos y premios" };

const METRIC_LABEL = { attendance: "visitas", workouts: "entrenamientos", manual: "puntos" } as const;
const REDEMPTION_META = {
  pending: { tone: "brand", label: "Pendiente", icon: "clock" },
  approved: { tone: "success", label: "Aprobado", icon: undefined },
  fulfilled: { tone: "success", label: "Retirado", icon: undefined },
  rejected: { tone: "danger", label: "Rechazado · puntos devueltos", icon: undefined },
} as const;

export default async function ChallengesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const today = localDate(ctx.gym.timezone);

  const [{ data: challenges }, { data: mine }, { data: rewards }, { data: redemptions }, { data: ledger }, { data: leaderboard }] = await Promise.all([
    supabase
      .from("challenges")
      .select("id, title, description, scope, metric, target_value, starts_on, ends_on, points_reward, completed_at")
      .eq("gym_id", gymId)
      .eq("is_published", true)
      .gte("ends_on", today)
      .order("ends_on"),
    supabase.from("challenge_participants").select("challenge_id, progress, completed_at").eq("gym_id", gymId).eq("member_id", ctx.user.id),
    supabase.from("rewards").select("id, name, description, image_url, points_cost, stock").eq("gym_id", gymId).eq("is_active", true).order("points_cost"),
    supabase
      .from("reward_redemptions")
      .select("id, reward_id, points_cost, status, created_at, notes")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("points_transactions")
      .select("id, amount, event_type, note, created_at")
      .eq("gym_id", gymId)
      .eq("member_id", ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.rpc("gym_leaderboard", { p_gym: gymId, p_days: 30 }),
  ]);

  const challengeIds = (challenges ?? []).map((c) => c.id);
  const { data: participants } = challengeIds.length
    ? await supabase.from("challenge_participants").select("challenge_id, progress").in("challenge_id", challengeIds)
    : { data: [] };
  const counts = new Map<string, { n: number; total: number }>();
  for (const p of participants ?? []) {
    const c = counts.get(p.challenge_id) ?? { n: 0, total: 0 };
    counts.set(p.challenge_id, { n: c.n + 1, total: c.total + p.progress });
  }
  const myById = new Map((mine ?? []).map((m) => [m.challenge_id, m]));
  const rewardNames = new Map((rewards ?? []).map((r) => [r.id, r.name]));
  const missingRewardIds = (redemptions ?? []).map((r) => r.reward_id).filter((id) => !rewardNames.has(id));
  if (missingRewardIds.length) {
    const { data: extra } = await supabase.from("rewards").select("id, name").in("id", missingRewardIds);
    for (const r of extra ?? []) rewardNames.set(r.id, r.name);
  }
  const { data: balanceRow } = await supabase.from("member_point_balances").select("balance").eq("gym_id", gymId).eq("member_id", ctx.user.id).maybeSingle();
  const balance = balanceRow?.balance ?? 0;
  const myRank = (leaderboard ?? []).find((r) => r.member_id === ctx.user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Desafíos y premios"
        description="Sumate a desafíos, subí en el ranking y canjeá tus puntos."
        actions={
          <div className="flex items-center gap-2 rounded-xl border bg-white/[0.03] px-3 py-2">
            <Coins className="size-4 text-success" />
            <span className="tabular text-sm font-semibold">{formatNumber(balance)}</span>
            <span className="text-xs text-muted-foreground">puntos</span>
          </div>
        }
      />

      <Tabs defaultValue="challenges">
        <TabsList>
          <TabsTrigger value="challenges">Desafíos</TabsTrigger>
          <TabsTrigger value="leaderboard">Ranking</TabsTrigger>
          <TabsTrigger value="rewards">Premios</TabsTrigger>
          <TabsTrigger value="points">Puntos</TabsTrigger>
        </TabsList>

        <TabsContent value="challenges" className="mt-4">
          {(challenges ?? []).length === 0 ? (
            <EmptyState icon={Trophy} title="No hay desafíos activos" description="Tu gimnasio no publicó desafíos por ahora. Volvé a fijarte pronto." />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {challenges!.map((c) => {
                const me = myById.get(c.id);
                const stats = counts.get(c.id) ?? { n: 0, total: 0 };
                const progress = c.scope === "group" ? stats.total : (me?.progress ?? 0);
                const pct = Math.min(100, Math.round((progress / c.target_value) * 100));
                const started = c.starts_on <= today;
                const done = c.scope === "group" ? Boolean(c.completed_at) : Boolean(me?.completed_at);
                return (
                  <li key={c.id} className="gymos-card flex flex-col gap-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h3 className="font-semibold">{c.title}</h3>
                        <p className="text-xs text-muted-foreground">
                          {c.scope === "group" ? "Meta grupal" : "Individual"} · {formatNumber(c.target_value)} {METRIC_LABEL[c.metric]} ·{" "}
                          {started ? `termina el ${formatDate(c.ends_on)}` : `empieza el ${formatDate(c.starts_on)}`}
                        </p>
                      </div>
                      {c.points_reward > 0 && (
                        <span className="tabular shrink-0 rounded-lg bg-success/10 px-2 py-1 text-xs font-medium text-success">+{formatNumber(c.points_reward)} pts</span>
                      )}
                    </div>
                    {c.description && <p className="text-sm text-zinc-300">{c.description}</p>}
                    {(me || c.scope === "group") && (
                      <div>
                        <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
                          <span>{c.scope === "group" ? "Progreso del equipo" : "Tu progreso"}</span>
                          <span className="tabular">
                            {formatNumber(progress)}/{formatNumber(c.target_value)}
                          </span>
                        </div>
                        <Progress value={pct} aria-label={`Progreso en ${c.title}`} />
                      </div>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Users className="size-3.5" /> {formatNumber(stats.n)} {stats.n === 1 ? "participante" : "participantes"}
                      </span>
                      {done ? (
                        <StatusBadge tone="success">Completado</StatusBadge>
                      ) : me ? (
                        <ActionButton
                          action={leaveChallenge}
                          payload={{ gymId, challengeId: c.id }}
                          variant="ghost"
                          confirm={{ title: `¿Dejar “${c.title}”?`, description: "Vas a perder tu progreso en este desafío." }}
                          confirmLabel="Dejar"
                        >
                          Dejar
                        </ActionButton>
                      ) : (
                        <ActionButton action={joinChallenge} payload={{ gymId, challengeId: c.id }} variant="default">
                          Sumarme
                        </ActionButton>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="leaderboard" className="mt-4">
          <Section title="Mejores socios" description="Puntos ganados en los últimos 30 días" actions={myRank ? <span className="text-xs text-muted-foreground">Estás en el puesto #{myRank.rank}</span> : undefined}>
            {(leaderboard ?? []).length === 0 ? (
              <EmptyState icon={Crown} title="Todavía nadie sumó puntos" description="Registrá tus ingresos y terminá entrenamientos para aparecer acá." className="py-8" />
            ) : (
              <ol className="divide-y">
                {leaderboard!.slice(0, 20).map((r) => (
                  <li key={r.member_id} className={cn("flex items-center gap-3 py-2.5", r.member_id === ctx.user.id && "-mx-2 rounded-lg bg-brand-soft px-2")}>
                    <span className={cn("tabular w-6 text-center text-sm font-semibold", r.rank <= 3 ? "text-brand-highlight" : "text-muted-foreground")}>{r.rank}</span>
                    <UserAvatar name={r.full_name} src={r.avatar_url} className="size-8" />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {r.full_name}
                      {r.member_id === ctx.user.id && <span className="text-muted-foreground"> (vos)</span>}
                    </span>
                    <span className="tabular text-sm font-medium">{formatNumber(r.points)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="rewards" className="mt-4 space-y-6">
          {(rewards ?? []).length === 0 ? (
            <EmptyState icon={Gift} title="Todavía no hay premios" description="Tu gimnasio todavía no agregó premios al catálogo." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rewards!.map((r) => {
                const out = r.stock !== null && r.stock <= 0;
                const short = balance < r.points_cost;
                return (
                  <li key={r.id} className="gymos-card flex flex-col overflow-hidden">
                    {r.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.image_url} alt="" className="aspect-[16/9] w-full object-cover" />
                    ) : (
                      <div className="grid aspect-[16/9] place-items-center bg-brand-soft">
                        <Gift className="size-8 text-brand-highlight" aria-hidden />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <h3 className="font-semibold">{r.name}</h3>
                      {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
                      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                        <span className="tabular text-sm font-semibold">{formatNumber(r.points_cost)} pts</span>
                        {out ? (
                          <StatusBadge tone="neutral">Sin stock</StatusBadge>
                        ) : short ? (
                          <span className="text-xs text-muted-foreground">faltan {formatNumber(r.points_cost - balance)} pts</span>
                        ) : (
                          <ActionButton
                            action={redeemReward}
                            payload={{ rewardId: r.id }}
                            variant="default"
                            confirm={{ title: `¿Canjear “${r.name}”?`, description: `Se van a descontar ${formatNumber(r.points_cost)} puntos. Si el staff rechaza el pedido, te los devolvemos.` }}
                            confirmLabel="Canjear"
                          >
                            Canjear
                          </ActionButton>
                        )}
                      </div>
                      {r.stock !== null && r.stock > 0 && <span className="text-xs text-muted-foreground">quedan {formatNumber(r.stock)}</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {(redemptions ?? []).length > 0 && (
            <Section title="Tus pedidos">
              <ul className="divide-y">
                {redemptions!.map((r) => {
                  const meta = REDEMPTION_META[r.status];
                  return (
                    <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{rewardNames.get(r.reward_id) ?? "Premio"}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatRelative(r.created_at)} · {formatNumber(r.points_cost)} pts{r.notes ? ` · ${r.notes}` : ""}
                        </div>
                      </div>
                      <StatusBadge tone={meta.tone} icon={meta.icon}>
                        {meta.label}
                      </StatusBadge>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </TabsContent>

        <TabsContent value="points" className="mt-4">
          <Section title="Historial de puntos">
            {(ledger ?? []).length === 0 ? (
              <EmptyState icon={History} title="Todavía no tenés puntos" description="Los puntos aparecen acá a medida que los ganás y los canjeás." className="py-8" />
            ) : (
              <ul className="divide-y">
                {ledger!.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div>{POINT_EVENT_LABELS[t.event_type]}</div>
                      {t.note && <div className="truncate text-xs text-muted-foreground">{t.note}</div>}
                    </div>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-xs text-muted-foreground">{formatRelative(t.created_at)}</span>
                      <span className={cn("tabular w-14 text-right font-medium", t.amount > 0 ? "text-success" : "text-muted-foreground")}>
                        {t.amount > 0 ? "+" : ""}
                        {formatNumber(t.amount)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
