import { TriangleAlert } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";

/** Shown only while the Supabase environment variables are missing. */
export function SetupNotice({ compact = false }: { compact?: boolean }) {
  if (isSupabaseConfigured()) return null;
  return (
    <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-amber-100">
      <div className="flex items-center gap-2 font-medium text-warning">
        <TriangleAlert className="size-4" /> Falta configuración
      </div>
      <p className="mt-1.5 text-amber-100/80">
        GymOS todavía no está conectado a una base de datos. Configurá <code className="text-xs">NEXT_PUBLIC_SUPABASE_URL</code> y{" "}
        <code className="text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> en <code className="text-xs">.env.local</code>
        {compact ? "." : ", aplicá las migraciones de supabase/migrations y reiniciá el servidor. Mirá README.md."}
      </p>
    </div>
  );
}
