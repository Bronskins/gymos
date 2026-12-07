import { z } from "@/lib/zod";

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const challengeRefSchema = z.object({ gymId: z.uuid(), challengeId: z.uuid() });
export const redeemSchema = z.object({ rewardId: z.uuid() });

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
export const CHALLENGE_METRICS = ["attendance", "workouts", "manual"] as const;
export const CHALLENGE_SCOPES = ["individual", "group"] as const;

export const challengeSchema = z
  .object({
    gymId: z.uuid(),
    challengeId: z.uuid().optional(),
    title: z.string().trim().min(3, "Al menos 3 caracteres").max(100),
    description: optionalText(2000),
    scope: z.enum(CHALLENGE_SCOPES),
    metric: z.enum(CHALLENGE_METRICS),
    target_value: z.coerce.number().int("Solo números enteros").min(1, "Al menos 1").max(100000),
    starts_on: z.iso.date("Elegí una fecha de inicio"),
    ends_on: z.iso.date("Elegí una fecha de fin"),
    points_reward: z.coerce.number().int("Solo números enteros").min(0).max(100000),
    is_published: z.boolean(),
  })
  .refine((v) => v.ends_on >= v.starts_on, { path: ["ends_on"], message: "La fecha de fin tiene que ser igual o posterior a la de inicio" });

export const participantProgressSchema = z.object({
  gymId: z.uuid(),
  participantId: z.uuid(),
  progress: z.coerce.number().int().min(0).max(100000),
});

export const rewardSchema = z.object({
  gymId: z.uuid(),
  rewardId: z.uuid().optional(),
  name: z.string().trim().min(2, "Al menos 2 caracteres").max(80),
  description: optionalText(1000),
  image_url: z
    .string()
    .trim()
    .max(1024)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https:\/\//.test(v), "Usá un enlace https://"),
  points_cost: z.coerce.number().int("Solo números enteros").min(1, "Al menos 1 punto").max(1000000),
  stock: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(0).max(1000000).nullable()),
  is_active: z.boolean(),
});

export const rewardRefSchema = z.object({ gymId: z.uuid(), rewardId: z.uuid() });
export const rewardActiveSchema = rewardRefSchema.extend({ active: z.boolean() });

export const reviewRedemptionSchema = z.object({
  redemptionId: z.uuid(),
  status: z.enum(["approved", "fulfilled", "rejected"]),
  notes: optionalText(500),
});
