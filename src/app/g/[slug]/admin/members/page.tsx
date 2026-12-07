import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/shared/page-header";
import { InviteDialog } from "@/features/members/components/invite-dialog";
import { InvitesList } from "@/features/members/components/invites-list";
import { MembersTable, type MemberRow } from "@/features/members/components/members-table";
import { getProfilesMap } from "@/features/shared/queries";
import { requireGym } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Socios" };

export default async function MembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ invite?: string; activity?: string }>;
}) {
  const [{ slug }, { invite, activity }] = await Promise.all([params, searchParams]);
  const ctx = await requireGym(slug, { staff: true });
  const canManage = ctx.can("members.manage");
  const supabase = await createClient();

  const [{ data: members, error }, { data: invites }] = await Promise.all([
    supabase.rpc("member_activity", { p_gym: ctx.gym.id }),
    canManage
      ? supabase.from("gym_invites").select("*").eq("gym_id", ctx.gym.id).eq("role", "member").order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] }),
  ]);
  if (error) throw error;

  const trainerNames = await getProfilesMap(supabase, (members ?? []).flatMap((m) => m.trainer_ids));
  const rows: MemberRow[] = (members ?? []).map((m) => ({
    user_id: m.user_id,
    full_name: m.full_name,
    avatar_url: m.avatar_url,
    email: m.email,
    status: m.status,
    joined_at: m.joined_at,
    last_visit: m.last_visit,
    visits_30d: Number(m.visits_30d),
    days_since_activity: m.days_since_activity,
    activity: m.activity,
    trainer_names: m.trainer_ids.map((id) => trainerNames.get(id)?.full_name ?? "").filter(Boolean).join(", "),
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        title={canManage ? "Socios" : "Mis socios"}
        description={canManage ? `${rows.length} personas entrenan en ${ctx.gym.name}.` : "Socios asignados a vos."}
        actions={canManage && <InviteDialog gymId={ctx.gym.id} allowedRoles={["member"]} defaultOpen={invite === "1"} />}
      />
      <MembersTable rows={rows} basePath={`/g/${slug}/admin/members`} initialFilter={activity} />
      {canManage && (
        <Section title="Invitaciones para socios" description="Compartí un enlace o código. Cada persona crea su propia cuenta y se une al instante.">
          <InvitesList invites={invites ?? []} gymId={ctx.gym.id} siteUrl={env.siteUrl} />
        </Section>
      )}
    </div>
  );
}
