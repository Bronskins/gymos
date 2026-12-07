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
        <h1 className="text-xl font-semibold">{gymDown ? `${ctx.gym.name} no está disponible por el momento` : "Tu membresía no está activa"}</h1>
        <p className="text-sm text-muted-foreground">
          {gymDown
            ? ctx.membership.role === "owner"
              ? "La cuenta de este gimnasio fue suspendida. Comunicate con el soporte de GymOS para recuperar el acceso."
              : "La cuenta de GymOS de tu gimnasio está pausada. Consultá con el gimnasio."
            : "Acercate a recepción para reactivar tu membresía."}
        </p>
        <Button asChild variant="outline">
          <Link href="/gyms?stay=1">Volver a mis gimnasios</Link>
        </Button>
      </div>
    </div>
  );
}
