import type { Metadata } from "next";
import Link from "next/link";
import { Archive, ArchiveRestore, Gift, Inbox, Pencil, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import { deleteReward, setRewardActive } from "@/features/engagement/admin-actions";
import { RedemptionActions, RewardDialog } from "@/features/engagement/components/reward-admin";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatNumber, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Premios" };

const STATUS_META = {
  pending: { tone: "brand", label: "Pendiente", icon: "clock" },
  approved: { tone: "warning", label: "Listo para retirar", icon: undefined },
  fulfilled: { tone: "success", label: "Entregado", icon: undefined },
  rejected: { tone: "danger", label: "Rechazado · puntos devueltos", icon: undefined },
} as const;

export default async function AdminRewardsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { permission: "rewards.manage" });
  const supabase = await createClient();
  const gymId = ctx.gym.id;

  const [{ data: rewards }, { data: open }, { data: history }] = await Promise.all([
    supabase
      .from("rewards")
      .select("id, name, description, image_url, points_cost, stock, is_active")
      .eq("gym_id", gymId)
      .order("is_active", { ascending: false })
      .order("points_cost"),
    supabase
      .from("reward_redemptions")
      .select("id, reward_id, member_id, points_cost, status, created_at, notes")
      .eq("gym_id", gymId)
      .in("status", ["pending", "approved"])
      .order("created_at"),
    supabase
      .from("reward_redemptions")
      .select("id, reward_id, member_id, points_cost, status, created_at, reviewed_at, notes")
      .eq("gym_id", gymId)
      .in("status", ["fulfilled", "rejected"])
      .order("reviewed_at", { ascending: false })
      .limit(30),
  ]);

  const requests = open ?? [];
  const past = history ?? [];
  const people = await getProfilesMap(supabase, [...requests, ...past].map((r) => r.member_id));
  const rewardNames = new Map((rewards ?? []).map((r) => [r.id, r.name]));
  const redeemedRewardIds = new Set([...requests, ...past].map((r) => r.reward_id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Premios"
        description="Los socios canjean los puntos que ganan por los premios que ofrecés. Confirmá cada pedido cuando el socio lo retira."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/g/${slug}/admin/settings`}>
                <Settings2 /> Reglas de puntos
              </Link>
            </Button>
            <RewardDialog gymId={gymId} />
          </>
        }
      />

      <Tabs defaultValue={requests.length || !(rewards ?? []).length ? "requests" : "catalog"}>
        <TabsList>
          <TabsTrigger value="requests">
            Pedidos
            {requests.length > 0 && <span className="tabular ml-1.5 rounded-full bg-primary/20 px-1.5 text-[0.7rem] text-brand-highlight">{requests.length}</span>}
          </TabsTrigger>
          <TabsTrigger value="catalog">Catálogo</TabsTrigger>
        </TabsList>

        <TabsContent value="requests" className="mt-4 space-y-6">
          <Section title="Pedidos abiertos" description="Primero los más antiguos. Al rechazar, los puntos se devuelven automáticamente.">
            {requests.length === 0 ? (
              <EmptyState icon={Inbox} title="No hay pedidos abiertos" description="Cuando un socio canjee un premio, va a aparecer acá." className="py-8" />
            ) : (
              <ul className="divide-y">
                {requests.map((r) => {
                  const person = people.get(r.member_id);
                  const name = person?.full_name ?? "Socio";
                  const meta = STATUS_META[r.status];
                  return (
                    <li key={r.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-4">
                        <PersonCell name={name} src={person?.avatar_url} subtitle={`${formatRelative(r.created_at)} · ${formatNumber(r.points_cost)} pts`} />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                        <span className="text-sm font-medium">{rewardNames.get(r.reward_id) ?? "Premio"}</span>
                        <StatusBadge tone={meta.tone} icon={meta.icon}>
                          {meta.label}
                        </StatusBadge>
                        <RedemptionActions redemptionId={r.id} status={r.status as "pending" | "approved"} memberName={name} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          {past.length > 0 && (
            <Section title="Revisados recientemente">
              <ul className="divide-y">
                {past.map((r) => {
                  const person = people.get(r.member_id);
                  const meta = STATUS_META[r.status];
                  return (
                    <li key={r.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <PersonCell
                        name={person?.full_name ?? "Socio"}
                        src={person?.avatar_url}
                        subtitle={`${rewardNames.get(r.reward_id) ?? "Premio"} · ${formatNumber(r.points_cost)} pts${r.notes ? ` · ${r.notes}` : ""}`}
                      />
                      <span className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">{formatRelative(r.reviewed_at ?? r.created_at)}</span>
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </TabsContent>

        <TabsContent value="catalog" className="mt-4">
          {(rewards ?? []).length === 0 ? (
            <EmptyState
              icon={Gift}
              title="Todavía no hay premios"
              description="Agregá algunos premios, como un batido de proteína o un pase gratis para un invitado, para que los puntos valgan algo."
              action={<RewardDialog gymId={gymId} />}
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {rewards!.map((r) => {
                const out = r.stock !== null && r.stock <= 0;
                return (
                  <li key={r.id} className={cn("gymos-card flex flex-col overflow-hidden", !r.is_active && "opacity-60")}>
                    {r.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- user-supplied media URL
                      <img src={r.image_url} alt="" className="aspect-[16/9] w-full object-cover" />
                    ) : (
                      <div className="grid aspect-[16/9] place-items-center bg-brand-soft">
                        <Gift className="size-8 text-brand-highlight" aria-hidden />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold">{r.name}</h3>
                        {!r.is_active ? (
                          <StatusBadge tone="neutral" icon="pause">Archivado</StatusBadge>
                        ) : out ? (
                          <StatusBadge tone="warning">Sin stock</StatusBadge>
                        ) : null}
                      </div>
                      {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
                      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                        <span className="text-sm">
                          <span className="tabular font-semibold">{formatNumber(r.points_cost)} pts</span>
                          <span className="text-muted-foreground"> · {r.stock === null ? "ilimitado" : `quedan ${formatNumber(r.stock)}`}</span>
                        </span>
                        <span className="flex gap-1">
                          <RewardDialog
                            gymId={gymId}
                            reward={r}
                            trigger={
                              <Button variant="ghost" size="icon-sm" aria-label={`Editar ${r.name}`}>
                                <Pencil />
                              </Button>
                            }
                          />
                          <ActionButton action={setRewardActive} payload={{ gymId, rewardId: r.id, active: !r.is_active }} variant="ghost" size="icon-sm">
                            {r.is_active ? <Archive /> : <ArchiveRestore />}
                            <span className="sr-only">{r.is_active ? `Archivar ${r.name}` : `Restaurar ${r.name}`}</span>
                          </ActionButton>
                          {!redeemedRewardIds.has(r.id) && (
                            <ActionButton
                              action={deleteReward}
                              payload={{ gymId, rewardId: r.id }}
                              variant="ghost"
                              size="icon-sm"
                              confirm={{ title: `¿Eliminar “${r.name}”?`, description: "No se puede deshacer.", destructive: true }}
                              confirmLabel="Eliminar"
                            >
                              <Trash2 />
                              <span className="sr-only">Eliminar {r.name}</span>
                            </ActionButton>
                          )}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
