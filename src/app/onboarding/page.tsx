import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { OnboardingTabs } from "@/features/gyms/components/onboarding-forms";
import { getCurrentProfile, requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Get started" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  await requireUser("/onboarding");
  const [{ mode }, profile] = await Promise.all([searchParams, getCurrentProfile()]);
  const firstName = profile?.full_name.split(" ")[0];
  return (
    <div className="gymos-glow flex min-h-dvh flex-col items-center px-5 py-10">
      <Logo href="/gyms" />
      <div className="gymos-card mt-10 w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{firstName ? `Let's get started, ${firstName}` : "Let's get started"}</h1>
          <p className="text-sm text-muted-foreground">Launch your own gym on GymOS, or join one you train at.</p>
        </div>
        <OnboardingTabs initialMode={mode === "join" ? "join" : "create"} />
      </div>
      <Link href="/gyms" className="mt-6 text-sm text-muted-foreground hover:text-foreground">
        Back to my gyms
      </Link>
    </div>
  );
}
