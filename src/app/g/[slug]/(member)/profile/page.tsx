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

export const metadata: Metadata = { title: "Perfil" };

const ROLE_LABEL = { owner: "Dueño", admin: "Admin", trainer: "Entrenador", member: "Socio" } as const;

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
      <PageHeader title="Perfil" description="Tus datos personales y preferencias." />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Section title="Datos personales">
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
          <Section title="Membresía">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Gimnasio</dt>
                <dd className="truncate font-medium">{ctx.gym.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Rol</dt>
                <dd>{ROLE_LABEL[ctx.membership.role]}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Socio desde</dt>
                <dd>{formatDate(ctx.membership.joined_at)}</dd>
              </div>
              {ctx.membership.expires_at && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Vence</dt>
                  <dd>{formatDate(ctx.membership.expires_at)}</dd>
                </div>
              )}
            </dl>
          </Section>

          <Section title="Notificaciones">
            <NotificationPrefsForm initial={{ announcements: pref("announcements"), challenges: pref("challenges"), workouts: pref("workouts") }} />
          </Section>

          <Section title="Cuenta">
            <div className="flex flex-col gap-2">
              <Button asChild variant="outline" className="justify-start">
                <Link href={`/account/password?next=${encodeURIComponent(`/g/${slug}/profile`)}`}>
                  <KeyRound /> Cambiar contraseña
                </Link>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <Link href="/gyms">
                  <ArrowLeftRight /> Cambiar de gimnasio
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
