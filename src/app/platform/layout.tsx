import type { Metadata } from "next";
import { LogoMark } from "@/components/brand/logo";
import { ConsoleShell } from "@/components/layout/admin-shell";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getCurrentProfile, requirePlatformAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: { template: "%s · GymOS Platform", default: "GymOS Platform" } };

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  const profile = await getCurrentProfile();
  return (
    <ConsoleShell
      brand={{ mark: <LogoMark className="size-9" />, title: "GymOS", subtitle: "Platform console" }}
      mobileTitle="GymOS Platform"
      navLabel="Platform"
      nav={[
        { href: "/platform", label: "Overview", icon: "overview", exact: true },
        { href: "/platform/gyms", label: "Gyms", icon: "gyms" },
        { href: "/platform/plans", label: "Plans", icon: "plans" },
      ]}
      links={[{ href: "/gyms?stay=1", label: "My gyms", icon: "switch" }]}
      user={{ name: profile?.full_name ?? "", avatarUrl: profile?.avatar_url ?? null, roleLabel: "Platform admin" }}
      signOut={<SignOutButton compact />}
    >
      {children}
    </ConsoleShell>
  );
}
