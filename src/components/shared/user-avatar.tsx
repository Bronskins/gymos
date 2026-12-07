import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export function UserAvatar({ name, src, className }: { name: string | null | undefined; src?: string | null; className?: string }) {
  return (
    <Avatar className={cn("size-9 ring-1 ring-white/10", className)}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className="bg-brand-soft text-xs font-medium text-brand-highlight">{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

export function PersonCell({ name, subtitle, src }: { name: string; subtitle?: React.ReactNode; src?: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar name={name} src={src} className="size-8" />
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{name || "Unnamed"}</div>
        {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
      </div>
    </div>
  );
}
