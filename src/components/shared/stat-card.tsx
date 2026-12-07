import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** KPI tile: label, hero number, optional context line. Numbers are always real data. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "brand" | "success" | "warning" | "danger";
  className?: string;
}) {
  const toneClass = {
    default: "text-muted-foreground bg-white/5",
    brand: "text-brand-highlight bg-brand-soft",
    success: "text-success bg-success/10",
    warning: "text-warning bg-warning/10",
    danger: "text-destructive bg-destructive/10",
  }[tone];
  return (
    <div className={cn("gymos-card flex flex-col gap-3 p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.8rem] font-medium text-muted-foreground">{label}</span>
        {Icon && (
          <span className={cn("grid size-8 place-items-center rounded-lg", toneClass)}>
            <Icon className="size-4" aria-hidden />
          </span>
        )}
      </div>
      <div className="tabular text-[1.75rem] leading-none font-semibold tracking-tight">{value}</div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}
