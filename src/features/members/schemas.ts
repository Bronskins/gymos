import { z } from "@/lib/zod";
import { PERMISSIONS } from "@/lib/auth/permissions";

export const createInviteSchema = z.object({
  gymId: z.uuid(),
  role: z.enum(["member", "trainer", "admin"]),
  label: z.string().trim().max(80).optional(),
  maxUses: z.coerce.number().int().min(1).max(10000).nullable(),
  expiresInDays: z.coerce.number().int().min(1).max(365).nullable(),
});

export const inviteIdSchema = z.object({ gymId: z.uuid(), inviteId: z.uuid() });

export const updateMembershipSchema = z.object({
  gymId: z.uuid(),
  userId: z.uuid(),
  status: z.enum(["active", "inactive", "suspended", "pending"]).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  role: z.enum(["admin", "trainer", "member"]).optional(),
  permissions: z.array(z.enum(PERMISSIONS)).optional(),
  expires_at: z.string().nullable().optional(),
});

export const trainerAssignmentSchema = z.object({ gymId: z.uuid(), trainerId: z.uuid(), memberId: z.uuid() });

export const adjustPointsSchema = z.object({
  gymId: z.uuid(),
  memberId: z.uuid(),
  amount: z.coerce.number().int().refine((n) => n !== 0, "La cantidad no puede ser cero").refine((n) => Math.abs(n) <= 100000, "Es demasiado grande"),
  note: z.string().trim().min(3, "Explicá el motivo").max(300),
});

export const manualCheckInSchema = z.object({ gymId: z.uuid(), memberId: z.uuid() });
