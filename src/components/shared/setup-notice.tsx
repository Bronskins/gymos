import { TriangleAlert } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";

/** Shown only while the Supabase environment variables are missing. */
export function SetupNotice({ compact = false }: { compact?: boolean }) {
  if (isSupabaseConfigured()) return null;
  return (
    <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-amber-100">
      <div className="flex items-center gap-2 font-medium text-warning">
        <TriangleAlert className="size-4" /> Configuration required
      </div>
      <p className="mt-1.5 text-amber-100/80">
        GymOS is not connected to a database yet. Set <code className="text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code className="text-xs">.env.local</code>
        {compact ? "." : ", apply the migrations in supabase/migrations, and restart the server. See README.md."}
      </p>
    </div>
  );
}
