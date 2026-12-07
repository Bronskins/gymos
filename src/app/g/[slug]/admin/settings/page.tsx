import type { Metadata } from "next";
import { CreditCard } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, Section } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { GymOperationsForm, GymProfileForm, PointRulesForm } from "@/features/gyms/components/settings-forms";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { anyOf: ["settings.manage", "rewards.manage"] });
  const supabase = await createClient();
  const gymId = ctx.gym.id;
  const isOwner = ctx.membership.role === "owner";

  const [{ data: settings }, { data: rules }, { data: subscription }, { data: audit }] = await Promise.all([
    supabase.from("gym_settings").select("*").eq("gym_id", gymId).single(),
    supabase.from("point_rules").select("*").eq("gym_id", gymId).order("event_type"),
    isOwner
      ? supabase.from("subscriptions").select("*, plan:subscription_plans!subscriptions_plan_id_fkey(*)").eq("gym_id", gymId).maybeSingle()
      : Promise.resolve({ data: null }),
    isOwner ? supabase.from("audit_logs").select("*").eq("gym_id", gymId).order("created_at", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
  ]);
  const actors = await getProfilesMap(supabase, (audit ?? []).map((a) => a.actor_id ?? ""));
  const canSettings = ctx.can("settings.manage");

  return (
    <div className="space-y-8">
      <PageHeader title="Settings" description={`Configure ${ctx.gym.name}.`} />
      <Tabs defaultValue={canSettings ? "profile" : "points"}>
        <TabsList className="flex w-full justify-start overflow-x-auto sm:w-auto">
          {canSettings && <TabsTrigger value="profile">Gym profile</TabsTrigger>}
          {canSettings && <TabsTrigger value="operations">Operations</TabsTrigger>}
          {ctx.can("rewards.manage") && <TabsTrigger value="points">Points</TabsTrigger>}
          {isOwner && <TabsTrigger value="billing">Plan</TabsTrigger>}
          {isOwner && <TabsTrigger value="audit">Audit log</TabsTrigger>}
        </TabsList>

        {canSettings && (
          <TabsContent value="profile" className="pt-4">
            <Section title="Gym profile" description="How your gym appears to members.">
              <GymProfileForm gym={ctx.gym} />
            </Section>
          </TabsContent>
        )}
        {canSettings && settings && (
          <TabsContent value="operations" className="pt-4">
            <Section title="Operations" description="Retention thresholds and check-in behaviour. Indicators are transparent rules, not predictions.">
              <GymOperationsForm settings={settings} />
            </Section>
          </TabsContent>
        )}
        {ctx.can("rewards.manage") && (
          <TabsContent value="points" className="pt-4">
            <Section title="Point rules" description="Points are awarded automatically and recorded in an auditable ledger.">
              <PointRulesForm gymId={gymId} rules={rules ?? []} />
            </Section>
          </TabsContent>
        )}
        {isOwner && (
          <TabsContent value="billing" className="pt-4">
            <Section title="GymOS plan">
              {subscription?.plan ? (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand-highlight">
                      <CreditCard className="size-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2 font-medium">
                        {subscription.plan.name}
                        <StatusBadge tone={subscription.status === "active" ? "success" : subscription.status === "trialing" ? "brand" : "warning"}>
                          {subscription.status === "trialing" ? "Trial" : subscription.status.replace("_", " ")}
                        </StatusBadge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {subscription.plan.price_cents ? `${formatMoney(subscription.plan.price_cents, subscription.plan.currency)}/${subscription.plan.billing_interval}` : "Custom pricing"} ·{" "}
                        {subscription.plan.max_members ? `up to ${subscription.plan.max_members} members` : "unlimited members"}
                        {subscription.status === "trialing" && subscription.trial_ends_at ? ` · trial ends ${formatDate(subscription.trial_ends_at)}` : ""}
                      </div>
                    </div>
                  </div>
                  <p className="max-w-xs text-xs text-muted-foreground">
                    Online billing is not connected yet. Contact GymOS to change plans — your data and settings carry over.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No subscription found.</p>
              )}
            </Section>
          </TabsContent>
        )}
        {isOwner && (
          <TabsContent value="audit" className="pt-4">
            <Section title="Audit log" description="Sensitive changes in your gym, newest first.">
              <ul className="divide-y text-sm">
                {(audit ?? []).map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      <span className="font-medium">{actors.get(a.actor_id ?? "")?.full_name ?? "System"}</span>{" "}
                      <span className="text-muted-foreground">
                        {a.action} · {a.entity_type.replaceAll("_", " ")}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</span>
                  </li>
                ))}
                {(audit ?? []).length === 0 && <li className="py-4 text-muted-foreground">No entries yet.</li>}
              </ul>
            </Section>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
