import { AlertTriangle, CheckCircle2, Circle, Clock, PauseCircle, Sparkles, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "brand" | "neutral";

const TONES: Record<Tone, string> = {
  success: "bg-success/10 text-success ring-success/20",
  warning: "bg-warning/10 text-warning ring-warning/20",
  danger: "bg-destructive/10 text-destructive ring-destructive/20",
  brand: "bg-brand-soft text-brand-highlight ring-primary/25",
  neutral: "bg-white/5 text-muted-foreground ring-white/10",
};

const ICONS = { success: CheckCircle2, warning: AlertTriangle, danger: XCircle, brand: Sparkles, neutral: Circle };

/** Status pill: colour is always paired with an icon and a text label. */
export function StatusBadge({ tone, children, className, icon }: { tone: Tone; children: React.ReactNode; className?: string; icon?: "clock" | "pause" }) {
  const Icon = icon === "clock" ? Clock : icon === "pause" ? PauseCircle : ICONS[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONES[tone], className)}>
      <Icon className="size-3" aria-hidden />
      {children}
    </span>
  );
}

export const ACTIVITY_META = {
  active: { tone: "success", label: "Activo" },
  new: { tone: "brand", label: "Nuevo" },
  at_risk: { tone: "warning", label: "En riesgo" },
  follow_up: { tone: "danger", label: "Hacer seguimiento" },
  inactive_membership: { tone: "neutral", label: "Inactivo" },
} as const satisfies Record<string, { tone: Tone; label: string }>;

export const MEMBERSHIP_STATUS_META = {
  active: { tone: "success", label: "Activa" },
  pending: { tone: "brand", label: "Pendiente" },
  inactive: { tone: "neutral", label: "Inactiva" },
  suspended: { tone: "danger", label: "Suspendida" },
} as const satisfies Record<string, { tone: Tone; label: string }>;

export const GYM_STATUS_META = {
  trial: { tone: "brand", label: "Prueba" },
  active: { tone: "success", label: "Activo" },
  suspended: { tone: "danger", label: "Suspendido" },
  archived: { tone: "neutral", label: "Archivado" },
} as const satisfies Record<string, { tone: Tone; label: string }>;
