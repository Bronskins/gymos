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
  "members.manage": { label: "Socios", description: "Ver y administrar socios, invitaciones y membresías" },
  "trainers.manage": { label: "Entrenadores", description: "Invitar entrenadores y asignarles socios" },
  "workouts.manage": { label: "Rutinas", description: "Administrar la biblioteca de ejercicios y todas las rutinas" },
  "attendance.manage": { label: "Asistencia", description: "Usar el kiosco de ingreso y editar la asistencia" },
  "challenges.manage": { label: "Desafíos", description: "Crear y gestionar desafíos" },
  "rewards.manage": { label: "Premios y puntos", description: "Administrar premios, canjes y reglas de puntos" },
  "community.manage": { label: "Comunidad", description: "Publicar anuncios y moderar publicaciones" },
  "analytics.view": { label: "Estadísticas", description: "Ver estadísticas del negocio e indicadores de retención" },
  "settings.manage": { label: "Configuración", description: "Editar el perfil, la marca y la configuración del gimnasio" },
};

export const ROLE_LABELS: Record<GymRole, string> = {
  owner: "Dueño",
  admin: "Admin",
  trainer: "Entrenador",
  member: "Socio",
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
