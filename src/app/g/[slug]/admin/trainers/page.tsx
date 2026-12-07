import type { Metadata } from "next";
import { UserCog } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader, Section } from "@/components/shared/page-header";
import { MEMBERSHIP_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { PersonCell } from "@/components/shared/user-avatar";
import { InviteDialog } from "@/features/members/components/invite-dialog";
import { InvitesList } from "@/features/members/components/invites-list";
import { StaffEditor } from "@/features/members/components/staff-editor";
import { getProfilesMap } from "@/features/shared/queries";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { requireGym } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Entrenadores y staff" };

export default async function TrainersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { permission: "trainers.manage" });
  const supabase = await createClient();
  const isOwner = ctx.membership.role === "owner";
  const gymId = ctx.gym.id;

  const [{ data: staff }, { data: profiles }, { data: assignments }, { data: invites }] = await Promise.all([
    supabase.from("gym_memberships").select("*").eq("gym_id", gymId).in("role", ["owner", "admin", "trainer"]).order("role").order("joined_at"),
    supabase.from("trainer_profiles").select("*").eq("gym_id", gymId),
    supabase.from("trainer_assignments").select("trainer_id").eq("gym_id", gymId),
    supabase.from("gym_invites").select("*").eq("gym_id", gymId).in("role", isOwner ? ["trainer", "admin"] : ["trainer"]).order("created_at", { ascending: false }).limit(20),
  ]);
  const names = await getProfilesMap(supabase, (staff ?? []).map((s) => s.user_id));
  const profileBy = new Map((profiles ?? []).map((p) => [p.user_id, p]));
  const clientCount = (assignments ?? []).reduce<Record<string, number>>((acc, a) => ((acc[a.trainer_id] = (acc[a.trainer_id] ?? 0) + 1), acc), {});

  return (
    <div className="space-y-8">
      <PageHeader
        title="Entrenadores y staff"
        description="Tu equipo de entrenadores, sus socios y sus niveles de acceso."
        actions={<InviteDialog gymId={gymId} allowedRoles={isOwner ? ["trainer", "admin"] : ["trainer"]} defaultRole="trainer" />}
      />

      {(staff ?? []).length <= 1 ? (
        <EmptyState icon={UserCog} title="Todavía no hay entrenadores" description="Invitá a tus entrenadores. Van a ver a sus socios asignados y podrán armar rutinas." />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(staff ?? []).map((s) => {
          const tp = profileBy.get(s.user_id);
          const name = names.get(s.user_id)?.full_name ?? "Miembro del staff";
          const status = MEMBERSHIP_STATUS_META[s.status];
          return (
            <div key={s.id} className="gymos-card flex flex-col gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <PersonCell name={name} src={names.get(s.user_id)?.avatar_url} subtitle={ROLE_LABELS[s.role]} />
                {s.status !== "active" && <StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
              </div>
              {tp?.bio && <p className="line-clamp-2 text-sm text-muted-foreground">{tp.bio}</p>}
              {(tp?.specialties.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tp!.specialties.map((sp) => (
                    <Badge key={sp} variant="outline" className="text-xs">{sp}</Badge>
                  ))}
                </div>
              )}
              <div className="mt-auto flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  <span className="tabular font-medium text-foreground">{clientCount[s.user_id] ?? 0}</span> socios asignados
                </span>
                {isOwner && s.role !== "owner" && s.user_id !== ctx.user.id && (
                  <StaffEditor gymId={gymId} userId={s.user_id} name={name} role={s.role} status={s.status} permissions={s.permissions} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Section title="Invitaciones para el staff" description="Códigos de invitación para entrenadores y admins. Asigná socios a entrenadores desde la página de cada socio.">
        <InvitesList invites={invites ?? []} gymId={gymId} siteUrl={env.siteUrl} />
      </Section>
    </div>
  );
}
