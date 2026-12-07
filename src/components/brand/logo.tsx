import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-8", className)}>
      <defs>
        <linearGradient id="gymos-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A78BFA" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#191923" />
      <rect x="0.5" y="0.5" width="63" height="63" rx="15.5" fill="none" stroke="rgba(255,255,255,0.08)" />
      <path d="M18 22h6v20h-6zM40 22h6v20h-6zM12 27h4v10h-4zM48 27h4v10h-4zM24 29.5h16v5H24z" fill="url(#gymos-mark)" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span className="text-[1.05rem]">
        Gym<span className="text-brand-highlight">OS</span>
      </span>
    </Link>
  );
}

/** Tenant brand: the gym's logo if it has one, otherwise a monogram in its brand colour. */
export function GymMark({ name, logoUrl, className }: { name: string; logoUrl?: string | null; className?: string }) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- tenant-hosted image of unknown dimensions
    return <img src={logoUrl} alt={`${name} logo`} className={cn("size-9 rounded-xl object-cover", className)} />;
  }
  const letters = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 place-items-center rounded-xl bg-brand-soft text-sm font-semibold text-brand-highlight ring-1 ring-inset ring-white/10",
        className,
      )}
    >
      {letters}
    </span>
  );
}
