import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck, Globe, Mail, MapPin, UserCog, Users } from "lucide-react";
import { GymMark } from "@/components/brand/logo";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { GYM_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import { GymStatusControl, SubscriptionForm } from "@/features/platform/components/gym-controls";
import { OwnerInviteButton } from "@/features/platform/components/gym-provisioning";
import { getProfilesMap } from "@/features/shared/queries";
import { requirePlatformAdmin } from "@/lib/auth/session";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Gimnasio" };

export default async function PlatformGymPage({ params }: { params: Promise<{ gymId: string }> }) {
  await requirePlatformAdmin();
  const { gymId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(gymId)) notFound();
  const supabase = await createClient();

  const [{ data: gym }, { data: subscription }, { data: plans }, { data: tenants }, { data: audit }] = await Promise.all([
    supabase.from("gyms").select("*").eq("id", gymId).maybeSingle(),
    supabase.from("subscriptions").select("plan_id, status, trial_ends_at, current_period_end").eq("gym_id", gymId).maybeSingle(),
    supabase.from("subscription_plans").select("id, name, is_active, price_cents, currency, billing_interval, max_members, max_trainers").order("sort_order"),
    supabase.rpc("platform_gyms"),
    supabase.from("audit_logs").select("id, actor_id, action, entity_type, created_at").eq("gym_id", gymId).order("created_at", { ascending: false }).limit(25),
  ]);
  if (!gym) notFound();
  const row = (tenants ?? []).find((t) => t.id === gymId);
  const plan = (plans ?? []).find((p) => p.id === subscription?.plan_id);
  const actors = await getProfilesMap(supabase, (audit ?? []).map((a) => a.actor_id ?? ""));
  const location = [gym.city, gym.country].filter(Boolean).join(", ");

  return (
    <div className="space-y-6">
      <Link href="/platform/gyms" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Gimnasios
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <GymMark name={gym.name} logoUrl={gym.logo_url} className="size-10" />
            {gym.name}
            <StatusBadge tone={GYM_STATUS_META[gym.status].tone}>{GYM_STATUS_META[gym.status].label}</StatusBadge>
          </span>
        }
        description={`/g/${gym.slug} · ${gym.timezone} · creado el ${formatDate(gym.created_at)}`}
        actions={!row?.owner_id && gym.status !== "archived" ? <OwnerInviteButton gymId={gym.id} /> : undefined}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Socios activos"
          value={formatNumber(row?.member_count ?? 0)}
          hint={plan?.max_members ? `de ${formatNumber(plan.max_members)} del plan` : "Sin límite en el plan"}
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Entrenadores activos"
          value={formatNumber(row?.trainer_count ?? 0)}
          hint={plan?.max_trainers ? `de ${formatNumber(plan.max_trainers)} del plan` : "Sin límite en el plan"}
          icon={UserCog}
        />
        <StatCard label="Ingresos · 30 días" value={formatNumber(row?.checkins_30d ?? 0)} icon={CalendarCheck} />
        <StatCard
          label="Plan"
          value={plan?.name ?? "—"}
          hint={plan ? (plan.price_cents ? `${formatMoney(plan.price_cents, plan.currency)}/${plan.billing_interval === "year" ? "año" : "mes"}` : "Precio a medida") : undefined}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Section title="Suscripción" description="Plan de GymOS de este gimnasio">
            {subscription ? (
              <SubscriptionForm gymId={gym.id} plans={plans ?? []} subscription={subscription} />
            ) : (
              <p className="text-sm text-muted-foreground">Este gimnasio no tiene registro de suscripción.</p>
            )}
          </Section>
          <Section title="Auditoría" description="Cambios sensibles en este gimnasio, primero los más recientes">
            {(audit ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay registros.</p>
            ) : (
              <ul className="divide-y text-sm">
                {audit!.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      <span className="font-medium">{actors.get(a.actor_id ?? "")?.full_name ?? "Sistema"}</span>{" "}
                      <span className="text-muted-foreground">
                        {a.action} · {a.entity_type.replaceAll("_", " ")}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Estado">
            <GymStatusControl gymId={gym.id} gymName={gym.name} status={gym.status} />
          </Section>
          <Section title="Dueño">
            {row?.owner_id ? (
              <PersonCell name={row.owner_name ?? "Dueño"} subtitle={row.owner_email ?? undefined} />
            ) : (
              <EmptyState
                icon={UserCog}
                title="Todavía no tiene dueño"
                description="Generá una invitación de dueño y mandale el enlace al dueño del gimnasio. Solo funciona un enlace de dueño a la vez."
                className="py-6"
              />
            )}
          </Section>
          <Section title="Contacto">
            <dl className="space-y-2 text-sm">
              {[
                { icon: Mail, value: gym.email },
                { icon: Globe, value: gym.website },
                { icon: MapPin, value: [gym.address, location].filter(Boolean).join(" · ") || null },
              ].map(({ icon: Icon, value }, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <dd className={value ? "" : "text-muted-foreground"}>{value ?? "Sin datos"}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>
      </div>
    </div>
  );
}
