import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Section } from "@/components/shared/page-header";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { NotificationPrefsForm, ProfileForm } from "@/features/profile/components/profile-forms";
import { getCurrentProfile, requireGym } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

const ROLE_LABEL = { owner: "Owner", admin: "Admin", trainer: "Trainer", member: "Member" } as const;

export default async function ProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const [profile, { data: details }] = await Promise.all([
    getCurrentProfile(),
    supabase.from("profile_details").select("email, phone, birth_date, gender, height_cm, fitness_goals, notification_prefs").eq("user_id", ctx.user.id).maybeSingle(),
  ]);
  const prefs = (details?.notification_prefs ?? {}) as Record<string, unknown>;
  const pref = (key: string) => (typeof prefs[key] === "boolean" ? (prefs[key] as boolean) : true);

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="Your personal details and preferences." />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Section title="Personal details">
          <ProfileForm
            initial={{
              userId: ctx.user.id,
              full_name: profile?.full_name ?? "",
              avatar_url: profile?.avatar_url ?? null,
              email: details?.email ?? ctx.user.email,
              phone: details?.phone ?? null,
              birth_date: details?.birth_date ?? null,
              gender: details?.gender ?? null,
              height_cm: details?.height_cm ?? null,
              fitness_goals: details?.fitness_goals ?? null,
            }}
          />
        </Section>

        <div className="space-y-6">
          <Section title="Membership">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Gym</dt>
                <dd className="truncate font-medium">{ctx.gym.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Role</dt>
                <dd>{ROLE_LABEL[ctx.membership.role]}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Member since</dt>
                <dd>{formatDate(ctx.membership.joined_at)}</dd>
              </div>
              {ctx.membership.expires_at && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Expires</dt>
                  <dd>{formatDate(ctx.membership.expires_at)}</dd>
                </div>
              )}
            </dl>
          </Section>

          <Section title="Notifications">
            <NotificationPrefsForm initial={{ announcements: pref("announcements"), challenges: pref("challenges"), workouts: pref("workouts") }} />
          </Section>

          <Section title="Account">
            <div className="flex flex-col gap-2">
              <Button asChild variant="outline" className="justify-start">
                <Link href={`/account/password?next=${encodeURIComponent(`/g/${slug}/profile`)}`}>
                  <KeyRound /> Change password
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/gyms">
                  <ArrowLeftRight /> Switch gym
                </Link>
              </Button>
              <SignOutButton />
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
