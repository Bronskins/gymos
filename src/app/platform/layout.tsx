import type { Metadata } from "next";
import { LogoMark } from "@/components/brand/logo";
import { ConsoleShell } from "@/components/layout/admin-shell";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getCurrentProfile, requirePlatformAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: { template: "%s · GymOS Plataforma", default: "GymOS Plataforma" } };

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  const profile = await getCurrentProfile();
  return (
    <ConsoleShell
      brand={{ mark: <LogoMark className="size-9" />, title: "GymOS", subtitle: "Consola de la plataforma" }}
      mobileTitle="GymOS Plataforma"
      navLabel="Plataforma"
      nav={[
        { href: "/platform", label: "Resumen", icon: "overview", exact: true },
        { href: "/platform/gyms", label: "Gimnasios", icon: "gyms" },
        { href: "/platform/plans", label: "Planes", icon: "plans" },
      ]}
      links={[{ href: "/gyms?stay=1", label: "Mis gimnasios", icon: "switch" }]}
      user={{ name: profile?.full_name ?? "", avatarUrl: profile?.avatar_url ?? null, roleLabel: "Admin de la plataforma" }}
      signOut={<SignOutButton compact />}
    >
      {children}
    </ConsoleShell>
  );
}
