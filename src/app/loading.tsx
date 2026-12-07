import { Loader2 } from "lucide-react";

/** App-wide streaming fallback (Cache Components: gives every route a static shell). */
export default function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Cargando">
      <Loader2 className="size-6 animate-spin text-brand-highlight" />
    </div>
  );
}
