/**
 * Permission model shared by UI and server code. The database (RLS + private.has_permission)
 * is the source of truth; this module mirrors it so the UI can hide what the user can't do.
 */
import type { GymRole } from "@/lib/supabase/database.types";

export const PERMISSIONS = [
  "members.manage",
  "trainers.manage",
  "workouts.manage",
  "attendance.manage",
  "challenges.manage",
  "rewards.manage",
  "community.manage",
  "analytics.view",
  "settings.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, { label: string; description: string }> = {
  "members.manage": { label: "Members", description: "View and manage members, invites and memberships" },
  "trainers.manage": { label: "Trainers", description: "Invite trainers and assign them to members" },
  "workouts.manage": { label: "Workouts", description: "Manage the exercise library and all workout plans" },
  "attendance.manage": { label: "Attendance", description: "Run the check-in kiosk and edit attendance" },
  "challenges.manage": { label: "Challenges", description: "Create and run challenges" },
  "rewards.manage": { label: "Rewards & points", description: "Manage rewards, redemptions and point rules" },
  "community.manage": { label: "Community", description: "Publish announcements and moderate posts" },
  "analytics.view": { label: "Analytics", description: "View business analytics and retention indicators" },
  "settings.manage": { label: "Settings", description: "Edit gym profile, branding and configuration" },
};

export const ROLE_LABELS: Record<GymRole, string> = {
  owner: "Owner",
  admin: "Admin",
  trainer: "Trainer",
  member: "Member",
};

export type MembershipLike = { role: GymRole; permissions: readonly string[] };

export function isStaffRole(role: GymRole): boolean {
  return role === "owner" || role === "admin" || role === "trainer";
}

export function hasPermission(m: MembershipLike | null | undefined, permission: Permission): boolean {
  if (!m) return false;
  if (m.role === "owner") return true;
  return m.role === "admin" && m.permissions.includes(permission);
}

export function canManageTraining(m: MembershipLike | null | undefined): boolean {
  return !!m && (m.role === "trainer" || hasPermission(m, "workouts.manage"));
}

export function canViewAnalytics(m: MembershipLike | null | undefined): boolean {
  return hasPermission(m, "analytics.view") || hasPermission(m, "members.manage");
}
