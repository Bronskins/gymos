import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, CalendarCheck, CircleDollarSign, UserCog, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { GYM_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { CreateGymDialog } from "@/features/platform/components/gym-provisioning";
import type { PlatformOverview } from "@/features/shared/queries";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { formatMoney, formatNumber, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Resumen" };

const SUB_LABELS = { trialing: "En prueba", active: "Activa", past_due: "Pago vencido", canceled: "Cancelada", incomplete: "Incompleta" } as const;

export default async function PlatformOverviewPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const [{ data: overviewData, error }, { data: gyms }, { data: plans }] = await Promise.all([
    supabase.rpc("platform_overview"),
    supabase.rpc("platform_gyms"),
    supabase.from("subscription_plans").select("code, name").eq("is_active", true).order("sort_order"),
  ]);
  if (error || !overviewData) throw new Error("No se pudo cargar el resumen de la plataforma.");
  const o = overviewData as PlatformOverview;
  const recent = (gyms ?? []).slice(0, 6);
  const needsOwner = (gyms ?? []).filter((g) => !g.owner_id && g.status !== "archived");
  const pastDue = (gyms ?? []).filter((g) => g.subscription_status === "past_due");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="GymOS Plataforma"
        title="Resumen"
        description="Todos los gimnasios de GymOS de un vistazo."
        actions={<CreateGymDialog plans={plans ?? []} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard label="Gimnasios" value={formatNumber(o.gyms_total)} hint={`${formatNumber(o.gyms_new_30d)} nuevos en los últimos 30 días`} icon={Building2} tone="brand" />
        <StatCard
          label="MRR contratado"
          value={formatMoney(o.mrr_cents)}
          hint="Precio de lista de las suscripciones activas. No es lo cobrado: el cobro no está conectado."
          icon={CircleDollarSign}
          tone="success"
        />
        <StatCard label="Socios activos" value={formatNumber(o.members_total)} hint={`${formatNumber(o.trainers_total)} entrenadores activos`} icon={Users} />
        <StatCard label="Ingresos · 30 días" value={formatNumber(o.checkins_30d)} hint={`${formatNumber(o.workouts_30d)} entrenamientos terminados`} icon={CalendarCheck} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Gimnasios por estado">
          <ul className="divide-y">
            {(Object.keys(GYM_STATUS_META) as (keyof typeof GYM_STATUS_META)[]).map((s) => (
              <li key={s} className="flex items-center justify-between py-2.5">
                <Link href={`/platform/gyms?status=${s}`} className="hover:underline">
                  <StatusBadge tone={GYM_STATUS_META[s].tone}>{GYM_STATUS_META[s].label}</StatusBadge>
                </Link>
                <span className="tabular text-sm font-medium">{formatNumber(o.gyms_by_status[s] ?? 0)}</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Suscripciones por estado">
          <ul className="divide-y">
            {(Object.keys(SUB_LABELS) as (keyof typeof SUB_LABELS)[]).map((s) => (
              <li key={s} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-muted-foreground">{SUB_LABELS[s]}</span>
                <span className="tabular font-medium">{formatNumber(o.subscriptions_by_status[s] ?? 0)}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      {(needsOwner.length > 0 || pastDue.length > 0) && (
        <Section title="Requieren atención" description="Gimnasios que todavía no tienen dueño y suscripciones con el pago vencido">
          <ul className="divide-y">
            {[...needsOwner.map((g) => ({ g, why: "Todavía no se unió ningún dueño" })), ...pastDue.map((g) => ({ g, why: "Suscripción con pago vencido" }))].map(({ g, why }) => (
              <li key={`${g.id}-${why}`}>
                <Link href={`/platform/gyms/${g.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-highlight">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{g.name}</span>
                    <span className="block text-xs text-muted-foreground">{why}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="Gimnasios más nuevos"
        actions={
          <Link href="/platform/gyms" className="inline-flex items-center gap-1 text-xs text-brand-highlight hover:underline">
            Todos los gimnasios <ArrowRight className="size-3" />
          </Link>
        }
      >
        {recent.length === 0 ? (
          <EmptyState icon={Building2} title="Todavía no hay gimnasios" description="Los gimnasios aparecen acá cuando los dueños se registran o cuando das de alta uno." className="py-8" />
        ) : (
          <ul className="divide-y">
            {recent.map((g) => (
              <li key={g.id}>
                <Link href={`/platform/gyms/${g.id}`} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{g.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {g.plan_name ?? "Sin plan"} · creado {formatRelative(g.created_at)}
                    </span>
                  </span>
                  <span className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Users className="size-3.5" /> {formatNumber(g.member_count)}
                    </span>
                    <span className="flex items-center gap-1">
                      <UserCog className="size-3.5" /> {formatNumber(g.trainer_count)}
                    </span>
                    <span className="flex items-center gap-1">
                      <CalendarCheck className="size-3.5" /> {formatNumber(g.checkins_30d)} ingresos
                    </span>
                    <StatusBadge tone={GYM_STATUS_META[g.status].tone}>{GYM_STATUS_META[g.status].label}</StatusBadge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
