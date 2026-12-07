import type { Metadata } from "next";
import Link from "next/link";
import { CircleX } from "lucide-react";
import { GymMark, Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { JoinGymForm } from "@/features/gyms/components/onboarding-forms";
import { getCurrentUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Unirte a un gimnasio" };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const invite = isSupabaseConfigured()
    ? (await (await createClient()).rpc("preview_invite", { p_code: code })).data?.[0]
    : undefined;
  const user = isSupabaseConfigured() ? await getCurrentUser() : null;
  const next = `/join/${encodeURIComponent(code)}`;

  return (
    <div className="gymos-glow flex min-h-dvh flex-col items-center px-5 py-10">
      <Logo />
      <div className="gymos-card mt-10 w-full max-w-md p-6 text-center sm:p-8">
        {!invite || !invite.is_valid ? (
          <div className="space-y-3">
            <CircleX className="mx-auto size-10 text-destructive" />
            <h1 className="text-xl font-semibold">Esta invitación no es válida</h1>
            <p className="text-sm text-muted-foreground">Puede que haya vencido o alcanzado su límite. Pedile un enlace nuevo a tu gimnasio.</p>
          </div>
        ) : (
          <div className="space-y-6">
            <GymMark name={invite.gym_name} logoUrl={invite.logo_url} className="mx-auto size-16 rounded-2xl text-lg" />
            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold">Unite a {invite.gym_name}</h1>
              <p className="text-sm text-muted-foreground">
                Te invitaron como <span className="text-foreground">{ROLE_LABELS[invite.role].toLowerCase()}</span>.
              </p>
            </div>
            {user ? (
              <div className="text-left">
                <JoinGymForm defaultCode={code} />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button asChild size="lg">
                  <Link href={`/signup?next=${encodeURIComponent(next)}`}>Crear cuenta para unirme</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href={`/login?next=${encodeURIComponent(next)}`}>Ya tengo cuenta</Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
