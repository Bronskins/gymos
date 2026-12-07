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

export const metadata: Metadata = { title: "Challenge" };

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
        <ArrowLeft className="size-4" /> Challenges
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {challenge.title}
            <StatusBadge tone={PHASE_META[phase].tone}>{challenge.completed_at ? "Goal reached" : PHASE_META[phase].label}</StatusBadge>
          </span>
        }
        description={
          <>
            {challenge.scope === "group" ? "Group goal" : "Individual goal"} of {formatNumber(challenge.target_value)} {unit} ·{" "}
            {formatDate(challenge.starts_on)} – {formatDate(challenge.ends_on)}
            {challenge.points_reward > 0 && ` · ${formatNumber(challenge.points_reward)} points on completion`}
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
                <Pencil /> Edit
              </Button>
            }
          />
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Participants" value={formatNumber(rows.length)} icon={Users} tone="brand" />
        {challenge.scope === "group" ? (
          <StatCard label="Team total" value={`${formatNumber(total)}/${formatNumber(challenge.target_value)}`} hint={unit} />
        ) : (
          <StatCard label="Completed" value={formatNumber(completed)} hint={rows.length ? `${Math.round((completed / rows.length) * 100)}% of participants` : undefined} tone="success" />
        )}
        <StatCard label="Tracking" value={isManual ? "Manual" : "Automatic"} hint={METRIC_OPTIONS[challenge.metric].label} />
      </div>

      {challenge.description && <p className="max-w-3xl text-sm whitespace-pre-line text-zinc-300">{challenge.description}</p>}

      <Section
        title="Participants"
        description={
          isManual
            ? "Enter each member's progress. Reaching the target completes the challenge and awards the points."
            : "Progress updates automatically when members check in or complete workouts."
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Nobody has joined yet"
            description={challenge.is_published ? "Members join from the Challenges tab of their app." : "This challenge is a draft. Publish it so members can join."}
            className="py-8"
          />
        ) : (
          <ul className="divide-y">
            {rows.map((p, i) => {
              const person = people.get(p.member_id);
              const name = person?.full_name ?? "Member";
              const pct = Math.min(100, Math.round((p.progress / challenge.target_value) * 100));
              return (
                <li key={p.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                  <span className="tabular hidden w-6 text-center text-sm text-muted-foreground sm:block">{i + 1}</span>
                  <Link href={`/g/${slug}/admin/members/${p.member_id}`} className="min-w-0 sm:w-64">
                    <PersonCell name={name} src={person?.avatar_url} subtitle={`Joined ${formatRelative(p.joined_at)}`} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    {challenge.scope === "individual" ? (
                      <div className="flex items-center gap-3">
                        <Progress value={pct} className="flex-1" aria-label={`${name} progress`} />
                        <span className="tabular w-20 text-right text-xs text-muted-foreground">
                          {formatNumber(p.progress)}/{formatNumber(challenge.target_value)}
                        </span>
                      </div>
                    ) : (
                      <span className="tabular text-sm text-muted-foreground">
                        {formatNumber(p.progress)} {unit} contributed
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {p.completed_at ? (
                      <StatusBadge tone="success">Completed</StatusBadge>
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
