import Link from "next/link";
import { ArrowRight, BarChart3, CalendarCheck, Dumbbell, QrCode, ShieldCheck, Sparkles, Trophy, Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { SetupNotice } from "@/components/shared/setup-notice";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

const FEATURES = [
  { icon: Users, title: "Member management", text: "Profiles, memberships, trainers and follow-ups in one place." },
  { icon: Dumbbell, title: "Training programs", text: "Build workouts from a rich exercise library and assign them in seconds." },
  { icon: QrCode, title: "QR attendance", text: "Signed, rotating check-in codes. No hardware required." },
  { icon: Trophy, title: "Gamification", text: "Points, challenges, leaderboards and rewards backed by an auditable ledger." },
  { icon: BarChart3, title: "Retention analytics", text: "Transparent inactivity rules flag members before they churn." },
  { icon: ShieldCheck, title: "Secure multi-tenancy", text: "Every gym is isolated at the database level with row-level security." },
];

export default async function HomePage() {
  const user = isSupabaseConfigured() ? await getCurrentUser() : null;
  return (
    <div className="gymos-glow min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Button asChild>
              <Link href="/gyms">
                Open GymOS <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild>
                <Link href="/signup">Start free trial</Link>
              </Button>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5">
        {!isSupabaseConfigured() && (
          <div className="mx-auto mt-4 max-w-2xl">
            <SetupNotice />
          </div>
        )}

        <section className="mx-auto max-w-3xl py-20 text-center sm:py-28">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
            <Sparkles className="size-3.5 text-brand-highlight" /> The operating system for modern gyms
          </div>
          <h1 className="text-gradient text-4xl leading-[1.08] font-semibold tracking-tight sm:text-6xl">
            Your gym. Your members. One premium platform.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground sm:text-lg">
            GymOS connects gyms with their members — training plans, check-ins, challenges and the business insight to keep people coming back.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/signup?next=/onboarding">
                Launch your gym <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/signup?next=${encodeURIComponent("/onboarding?mode=join")}`}>I have an invite code</Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">14-day free trial · No credit card required</p>
        </section>

        <section className="grid gap-4 pb-24 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="gymos-card p-6 transition-colors hover:border-white/15">
              <span className="mb-4 grid size-10 place-items-center rounded-xl bg-brand-soft ring-1 ring-inset ring-white/10">
                <Icon className="size-5 text-brand-highlight" />
              </span>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>

        <section className="gymos-hero mb-24 flex flex-col items-start justify-between gap-6 rounded-3xl border p-8 sm:flex-row sm:items-center sm:p-12">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Ready when your members are.</h2>
            <p className="mt-2 text-sm text-muted-foreground">Set up your gym in under five minutes and invite your first members today.</p>
          </div>
          <Button asChild size="lg">
            <Link href="/signup?next=/onboarding">
              <CalendarCheck /> Start free trial
            </Link>
          </Button>
        </section>
      </main>

      <footer className="border-t py-8 text-center text-xs text-muted-foreground">© GymOS. All rights reserved.</footer>
    </div>
  );
}
