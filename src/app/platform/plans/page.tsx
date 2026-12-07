import type { Metadata } from "next";
import { Archive, ArchiveRestore, Check, CreditCard, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { setPlanActive } from "@/features/platform/actions";
import { PlanDialog } from "@/features/platform/components/plan-dialog";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { formatMoney, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Planes" };

export default async function PlatformPlansPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const [{ data: plans }, { data: subs }] = await Promise.all([
    supabase
      .from("subscription_plans")
      .select("id, code, name, description, price_cents, currency, billing_interval, max_members, max_trainers, features, is_active, sort_order")
      .order("sort_order"),
    supabase.from("subscriptions").select("plan_id, status"),
  ]);
  const usage = new Map<string, number>();
  for (const s of subs ?? []) if (s.status !== "canceled") usage.set(s.plan_id, (usage.get(s.plan_id) ?? 0) + 1);
  const nextSort = Math.max(0, ...(plans ?? []).map((p) => p.sort_order)) + 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Planes"
        description="Lo que pagan los gimnasios por GymOS. Los límites de socios y entrenadores se controlan cuando alguien se une a un gimnasio."
        actions={<PlanDialog nextSort={nextSort} />}
      />

      {(plans ?? []).length === 0 ? (
        <EmptyState icon={CreditCard} title="No hay planes" description="Creá al menos un plan para poder dar de alta gimnasios." action={<PlanDialog nextSort={1} />} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans!.map((p) => (
            <li key={p.id} className={cn("gymos-card flex flex-col gap-4 p-5", !p.is_active && "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{p.name}</h2>
                  <div className="font-mono text-xs text-muted-foreground">{p.code}</div>
                </div>
                {!p.is_active && (
                  <StatusBadge tone="neutral" icon="pause">
                    Retirado
                  </StatusBadge>
                )}
              </div>
              <div>
                <span className="tabular text-2xl font-semibold">{p.price_cents ? formatMoney(p.price_cents, p.currency) : "A medida"}</span>
                {p.price_cents > 0 && <span className="text-sm text-muted-foreground">/{p.billing_interval === "year" ? "año" : "mes"}</span>}
                {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Socios</dt>
                  <dd className="tabular">{p.max_members ? formatNumber(p.max_members) : "Ilimitados"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Entrenadores</dt>
                  <dd className="tabular">{p.max_trainers ? formatNumber(p.max_trainers) : "Ilimitados"}</dd>
                </div>
              </dl>
              {p.features.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden /> {f}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                <span className="text-xs text-muted-foreground">
                  {formatNumber(usage.get(p.id) ?? 0)} {usage.get(p.id) === 1 ? "gimnasio" : "gimnasios"}
                </span>
                <span className="flex gap-1">
                  <PlanDialog
                    plan={p}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Editar ${p.name}`}>
                        <Pencil />
                      </Button>
                    }
                  />
                  <ActionButton
                    action={setPlanActive}
                    payload={{ planId: p.id, active: !p.is_active }}
                    variant="ghost"
                    size="icon-sm"
                    confirm={
                      p.is_active
                        ? { title: `¿Retirar ${p.name}?`, description: "No se va a poder asignar a gimnasios nuevos. Los gimnasios que ya lo tienen lo mantienen hasta que cambies su suscripción." }
                        : undefined
                    }
                    confirmLabel="Retirar"
                  >
                    {p.is_active ? <Archive /> : <ArchiveRestore />}
                    <span className="sr-only">{p.is_active ? `Retirar ${p.name}` : `Restaurar ${p.name}`}</span>
                  </ActionButton>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
