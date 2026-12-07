import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { GymMembershipRow, GymRow, ProfileRow } from "@/lib/supabase/database.types";
import { hasPermission, isStaffRole, type Permission } from "./permissions";

export type SessionUser = { id: string; email: string | null };

/** Verified identity for this request (JWT verified via getClaims). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
});

export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

export const getCurrentProfile = cache(async (): Promise<ProfileRow | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return data;
});

export const isPlatformAdmin = cache(async (): Promise<boolean> => {
  const user = await getCurrentUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return Boolean(data);
});

export type GymContext = {
  user: SessionUser;
  gym: GymRow;
  membership: GymMembershipRow;
  isStaff: boolean;
  can: (permission: Permission) => boolean;
};

/**
 * Resolves the gym from the URL slug and the caller's membership in it.
 * RLS guarantees the gym row is only readable by its members, so a missing row means
 * "not your gym" and we respond with 404 (no tenant enumeration).
 */
export const getGymContext = cache(async (slug: string): Promise<GymContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data: gym } = await supabase.from("gyms").select("*").eq("slug", slug).maybeSingle();
  if (!gym) return null;
  const { data: membership } = await supabase
    .from("gym_memberships")
    .select("*")
    .eq("gym_id", gym.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return null;
  return {
    user,
    gym,
    membership,
    isStaff: isStaffRole(membership.role),
    can: (permission) => hasPermission(membership, permission),
  };
});

export function gymIsOperational(ctx: GymContext): boolean {
  return (ctx.gym.status === "trial" || ctx.gym.status === "active") && ctx.membership.status === "active";
}

/** Page/action guard. Throws notFound() for non-members and redirects for missing permissions. */
export async function requireGym(
  slug: string,
  options: { staff?: boolean; permission?: Permission; anyOf?: Permission[]; trainingManager?: boolean } = {},
): Promise<GymContext> {
  await requireUser(`/g/${slug}`);
  const ctx = await getGymContext(slug);
  if (!ctx) notFound();
  if (!gymIsOperational(ctx)) redirect(`/g/${slug}/unavailable`);
  const forbidden =
    (options.staff && !ctx.isStaff) ||
    (options.permission && !ctx.can(options.permission)) ||
    (options.anyOf && !options.anyOf.some((p) => ctx.can(p))) ||
    (options.trainingManager && !(ctx.membership.role === "trainer" || ctx.can("workouts.manage")));
  if (forbidden) redirect(ctx.isStaff ? `/g/${slug}/admin` : `/g/${slug}`);
  return ctx;
}

export async function requirePlatformAdmin() {
  const user = await requireUser("/platform");
  if (!(await isPlatformAdmin())) notFound();
  return user;
}
