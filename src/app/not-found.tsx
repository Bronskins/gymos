import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="gymos-glow flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
      <Logo />
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">No encontramos esta página</h1>
        <p className="text-sm text-muted-foreground">Puede que el enlace esté mal o que no tengas acceso.</p>
      </div>
      <Button asChild variant="outline">
        <Link href="/gyms">Ir a mis gimnasios</Link>
      </Button>
    </div>
  );
}
