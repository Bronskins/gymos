import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Plus, ShieldCheck } from "lucide-react";
import { GymMark, Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { GYM_STATUS_META, StatusBadge } from "@/components/shared/status-badge";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { ROLE_LABELS, isStaffRole } from "@/lib/auth/permissions";
import { getCurrentProfile, isPlatformAdmin, requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mis gimnasios" };

export default async function GymsPage({ searchParams }: { searchParams: Promise<{ stay?: string }> }) {
  const user = await requireUser("/gyms");
  const supabase = await createClient();
  const [{ stay }, profile, platformAdmin, { data: memberships }] = await Promise.all([
    searchParams,
    getCurrentProfile(),
    isPlatformAdmin(),
    supabase
      .from("gym_memberships")
      .select("role, status, gym:gyms!gym_memberships_gym_id_fkey(id, slug, name, logo_url, status)")
      .eq("user_id", user.id)
      .order("created_at"),
  ]);

  const list = (memberships ?? []).filter((m) => m.gym);
  const homeFor = (slug: string, role: (typeof list)[number]["role"]) => (isStaffRole(role) ? `/g/${slug}/admin` : `/g/${slug}`);

  if (!stay && !platformAdmin) {
    if (list.length === 0) redirect("/onboarding");
    if (list.length === 1 && list[0].status === "active") redirect(homeFor(list[0].gym!.slug, list[0].role));
  }

  return (
    <div className="gymos-glow min-h-dvh px-5 py-10">
      <div className="mx-auto flex max-w-xl flex-col gap-8">
        <div className="flex items-center justify-between">
          <Logo href="/gyms?stay=1" />
          <SignOutButton />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Hola{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""} 👋</h1>
          <p className="text-sm text-muted-foreground">Elegí a dónde querés ir.</p>
        </div>

        {platformAdmin && (
          <Link href="/platform" className="gymos-card group flex items-center gap-4 p-4 transition-colors hover:border-primary/40">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand-highlight">
              <ShieldCheck className="size-5" />
            </span>
            <div className="flex-1">
              <div className="font-medium">GymOS Plataforma</div>
              <div className="text-xs text-muted-foreground">Consola de superadministrador</div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}

        <div className="space-y-3">
          {list.map((m) => (
            <Link
              key={m.gym!.id}
              href={homeFor(m.gym!.slug, m.role)}
              className="gymos-card group flex items-center gap-4 p-4 transition-colors hover:border-primary/40"
            >
              <GymMark name={m.gym!.name} logoUrl={m.gym!.logo_url} className="size-11" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{m.gym!.name}</div>
                <div className="text-xs text-muted-foreground">{ROLE_LABELS[m.role]}</div>
              </div>
              {m.gym!.status !== "active" && <StatusBadge tone={GYM_STATUS_META[m.gym!.status].tone}>{GYM_STATUS_META[m.gym!.status].label}</StatusBadge>}
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>

        <Button asChild variant="outline" size="lg">
          <Link href="/onboarding">
            <Plus /> Crear o unirte a otro gimnasio
          </Link>
        </Button>
      </div>
    </div>
  );
}
