"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="gymos-glow flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Algo salió mal</h1>
        <p className="text-sm text-muted-foreground">No pudimos cargar esta página. Probá de nuevo en unos segundos.</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => retry()}>Reintentar</Button>
        <Button asChild variant="outline">
          <Link href="/gyms">Ir a mis gimnasios</Link>
        </Button>
      </div>
    </div>
  );
}
