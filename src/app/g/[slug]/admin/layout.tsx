import { AdminShell } from "@/components/layout/admin-shell";
import type { NavItem } from "@/components/layout/nav-icons";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { ROLE_LABELS, canManageTraining, canViewAnalytics } from "@/lib/auth/permissions";
import { getCurrentProfile, requireGym } from "@/lib/auth/session";

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireGym(slug, { staff: true });
  const profile = await getCurrentProfile();
  const base = `/g/${slug}/admin`;
  const m = ctx.membership;
  const isTrainer = m.role === "trainer";

  const nav: (NavItem & { show: boolean })[] = [
    { href: base, label: "Resumen", icon: "overview", exact: true, show: true },
    { href: `${base}/members`, label: isTrainer ? "Mis socios" : "Socios", icon: "members", show: ctx.can("members.manage") || isTrainer },
    { href: `${base}/trainers`, label: "Entrenadores", icon: "trainers", show: ctx.can("trainers.manage") },
    { href: `${base}/workouts`, label: "Rutinas", icon: "workouts", show: canManageTraining(m) },
    { href: `${base}/exercises`, label: "Ejercicios", icon: "exercises", show: canManageTraining(m) },
    { href: `${base}/attendance`, label: "Asistencia", icon: "attendance", show: true },
    { href: `${base}/challenges`, label: "Desafíos", icon: "challenges", show: ctx.can("challenges.manage") },
    { href: `${base}/rewards`, label: "Premios", icon: "rewards", show: ctx.can("rewards.manage") },
    { href: `${base}/community`, label: "Comunidad", icon: "community", show: ctx.can("community.manage") },
    { href: `${base}/analytics`, label: "Estadísticas", icon: "analytics", show: canViewAnalytics(m) },
    { href: `${base}/settings`, label: "Configuración", icon: "settings", show: ctx.can("settings.manage") || ctx.can("rewards.manage") },
  ];

  return (
    <AdminShell
      gym={{ name: ctx.gym.name, slug, logoUrl: ctx.gym.logo_url, status: ctx.gym.status }}
      user={{ name: profile?.full_name ?? "", avatarUrl: profile?.avatar_url ?? null, roleLabel: ROLE_LABELS[m.role] }}
      nav={nav.filter((n) => n.show).map(({ href, label, icon, exact }) => ({ href, label, icon, exact }))}
      signOut={<SignOutButton compact />}
    >
      {children}
    </AdminShell>
  );
}
