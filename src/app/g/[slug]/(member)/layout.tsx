import { MemberShell } from "@/components/layout/member-shell";
import type { NavItem } from "@/components/layout/nav-icons";
import { getCurrentProfile, requireGym } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export default async function MemberLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug);
  const supabase = await createClient();
  const [profile, { count }] = await Promise.all([
    getCurrentProfile(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.user.id).or(`gym_id.is.null,gym_id.eq.${ctx.gym.id}`).is("read_at", null),
  ]);
  const base = `/g/${slug}`;
  const nav: NavItem[] = [
    { href: base, label: "Home", icon: "home", exact: true },
    { href: `${base}/workouts`, label: "Workouts", icon: "workouts" },
    { href: `${base}/progress`, label: "Progress", icon: "progress" },
    { href: `${base}/challenges`, label: "Challenges", icon: "challenges" },
    { href: `${base}/community`, label: "Community", icon: "community" },
  ];
  return (
    <MemberShell
      gym={{ name: ctx.gym.name, slug, logoUrl: ctx.gym.logo_url }}
      user={{ name: profile?.full_name ?? "", avatarUrl: profile?.avatar_url ?? null }}
      nav={nav}
      unread={count ?? 0}
      isStaff={ctx.isStaff}
    >
      {children}
    </MemberShell>
  );
}
