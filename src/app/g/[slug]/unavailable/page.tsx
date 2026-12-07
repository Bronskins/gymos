import Link from "next/link";
import { redirect } from "next/navigation";
import { PauseCircle } from "lucide-react";
import { GymMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { getGymContext, gymIsOperational } from "@/lib/auth/session";

export default async function UnavailablePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getGymContext(slug);
  if (!ctx) redirect("/gyms");
  if (gymIsOperational(ctx)) redirect(`/g/${slug}`);

  const gymDown = ctx.gym.status === "suspended" || ctx.gym.status === "archived";
  return (
    <div className="gymos-glow flex min-h-dvh items-center justify-center px-5">
      <div className="gymos-card w-full max-w-md space-y-5 p-8 text-center">
        <GymMark name={ctx.gym.name} logoUrl={ctx.gym.logo_url} className="mx-auto size-14" />
        <PauseCircle className="mx-auto size-8 text-warning" />
        <h1 className="text-xl font-semibold">{gymDown ? `${ctx.gym.name} is temporarily unavailable` : "Your membership is not active"}</h1>
        <p className="text-sm text-muted-foreground">
          {gymDown
            ? ctx.membership.role === "owner"
              ? "This gym account has been suspended. Please contact GymOS support to restore access."
              : "Your gym's GymOS account is paused. Please contact the gym for details."
            : "Please contact the front desk to reactivate your membership."}
        </p>
        <Button asChild variant="outline">
          <Link href="/gyms?stay=1">Back to my gyms</Link>
        </Button>
      </div>
    </div>
  );
}
