"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, LayoutDashboard } from "lucide-react";
import { GymMark } from "@/components/brand/logo";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { NAV_ICONS, type NavItem } from "./nav-icons";

type Props = {
  gym: { name: string; slug: string; logoUrl: string | null };
  user: { name: string; avatarUrl: string | null };
  nav: NavItem[];
  unread: number;
  isStaff: boolean;
  children: React.ReactNode;
};

const active = (pathname: string, item: NavItem) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** Mobile-first member app: compact header, bottom tab bar on phones, top tabs on desktop. */
export function MemberShell({ gym, user, nav, unread, isStaff, children }: Props) {
  const pathname = usePathname();
  const base = `/g/${gym.slug}`;
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          <Link href={base} className="flex min-w-0 items-center gap-2.5">
            <GymMark name={gym.name} logoUrl={gym.logoUrl} className="size-8" />
            <span className="truncate text-sm font-semibold">{gym.name}</span>
          </Link>
          <nav aria-label="Principal" className="ml-6 hidden flex-1 items-center gap-1 md:flex">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active(pathname, item) ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                  active(pathname, item) && "bg-white/[0.06] text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {isStaff && (
              <Link href={`${base}/admin`} className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-white/5 hover:text-foreground sm:flex">
                <LayoutDashboard className="size-4" /> Admin
              </Link>
            )}
            <Link href={`${base}/notifications`} className="relative rounded-lg p-2 text-muted-foreground hover:bg-white/5 hover:text-foreground" aria-label={`Notificaciones${unread ? ` (${unread} sin leer)` : ""}`}>
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary ring-2 ring-background" aria-hidden />}
            </Link>
            <Link href={`${base}/profile`} aria-label="Perfil" className="ml-1 rounded-full focus-visible:ring-2 focus-visible:ring-ring">
              <UserAvatar name={user.name} src={user.avatarUrl} className="size-8" />
            </Link>
          </div>
        </div>
      </header>

      <main className="gymos-glow min-h-[calc(100dvh-3.5rem)]">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8">{children}</div>
      </main>

      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 border-t bg-[#0d0d13]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {nav.slice(0, 5).map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const on = active(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={cn("flex flex-col items-center gap-1 py-2.5 text-[0.65rem] text-muted-foreground transition-colors", on && "text-foreground")}
                >
                  <Icon className={cn("size-5", on && "text-brand-highlight")} aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
