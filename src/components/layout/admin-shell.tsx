"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Menu, Smartphone } from "lucide-react";
import { useState } from "react";
import { GymMark, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { NAV_ICONS, type NavItem } from "./nav-icons";

type FooterLink = { href: string; label: string; icon: "member-app" | "switch" };

type ConsoleShellProps = {
  /** Sidebar header: mark + title + subtitle. */
  brand: { mark: React.ReactNode; title: string; subtitle: string };
  /** Title shown in the mobile top bar. */
  mobileTitle: string;
  navLabel: string;
  user: { name: string; avatarUrl: string | null; roleLabel: string };
  nav: NavItem[];
  links: FooterLink[];
  signOut: React.ReactNode;
  children: React.ReactNode;
};

const FOOTER_ICONS = { "member-app": Smartphone, switch: ArrowLeftRight };

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function SidebarContent({ brand, navLabel, user, nav, links, signOut, onNavigate }: Omit<ConsoleShellProps, "children" | "mobileTitle"> & { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 pt-5 pb-4">
        {brand.mark}
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{brand.title}</div>
          <div className="text-xs text-muted-foreground">{brand.subtitle}</div>
        </div>
      </div>
      <nav aria-label={navLabel} className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {nav.map((item) => {
          const Icon = NAV_ICONS[item.icon];
          const active = isActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-foreground",
                active && "bg-white/[0.06] text-foreground",
              )}
            >
              {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
              <Icon className={cn("size-4", active && "text-brand-highlight")} aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      {links.length > 0 && (
        <div className="space-y-1 border-t px-3 py-3">
          {links.map((l) => {
            const Icon = FOOTER_ICONS[l.icon];
            return (
              <Link key={l.href} href={l.href} onClick={onNavigate} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-white/[0.04] hover:text-foreground">
                <Icon className="size-4" /> {l.label}
              </Link>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-3 border-t px-4 py-3">
        <UserAvatar name={user.name} src={user.avatarUrl} className="size-8" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{user.name}</div>
          <div className="text-xs text-muted-foreground">{user.roleLabel}</div>
        </div>
        {signOut}
      </div>
    </div>
  );
}

/** Sidebar layout shared by the gym admin and the platform console. */
export function ConsoleShell({ children, mobileTitle, ...props }: ConsoleShellProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-sidebar lg:block">
        <SidebarContent {...props} />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur lg:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Abrir menú">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 bg-sidebar p-0">
            <SheetTitle className="sr-only">Menú</SheetTitle>
            <SidebarContent {...props} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <LogoMark className="size-6" /> {mobileTitle}
        </div>
      </header>
      <main className="gymos-glow min-h-dvh px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}

type AdminShellProps = {
  gym: { name: string; slug: string; logoUrl: string | null; status: string };
  user: ConsoleShellProps["user"];
  nav: NavItem[];
  signOut: React.ReactNode;
  children: React.ReactNode;
};

export function AdminShell({ gym, ...props }: AdminShellProps) {
  return (
    <ConsoleShell
      {...props}
      brand={{ mark: <GymMark name={gym.name} logoUrl={gym.logoUrl} />, title: gym.name, subtitle: gym.status === "trial" ? "Prueba · Admin" : "Admin" }}
      mobileTitle={gym.name}
      navLabel="Admin"
      links={[
        { href: `/g/${gym.slug}`, label: "App de socios", icon: "member-app" },
        { href: "/gyms?stay=1", label: "Cambiar de gimnasio", icon: "switch" },
      ]}
    />
  );
}
