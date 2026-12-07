import { z } from "@/lib/zod";
import { slugSchema } from "@/features/gyms/schemas";

export const GYM_STATUSES = ["trial", "active", "suspended", "archived"] as const;
export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "canceled", "incomplete"] as const;

const optionalInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int("Solo números enteros").min(min).max(max).nullable());
/** "" → null; otherwise a date (YYYY-MM-DD) turned into end-of-day UTC. */
const optionalDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Usá una fecha válida")
  .transform((v) => (v ? `${v}T23:59:59Z` : null));

export const platformCreateGymSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre del gimnasio").max(80),
  slug: slugSchema,
  planCode: z.string().regex(/^[a-z0-9_]{2,32}$/, "Elegí un plan"),
  timezone: z.string().min(1, "Elegí una zona horaria").max(64),
});

export const gymRefSchema = z.object({ gymId: z.uuid() });
export const gymStatusSchema = gymRefSchema.extend({ status: z.enum(GYM_STATUSES) });

export const subscriptionSchema = gymRefSchema.extend({
  planId: z.uuid("Elegí un plan"),
  status: z.enum(SUBSCRIPTION_STATUSES),
  trial_ends_at: optionalDate,
  current_period_end: optionalDate,
});

export const planSchema = z.object({
  planId: z.uuid().optional(),
  code: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,32}$/, "De 2 a 32 caracteres: minúsculas, números y _"),
  name: z.string().trim().min(2, "Al menos 2 caracteres").max(60),
  description: z.string().trim().max(300).optional().nullable().transform((v) => (v ? v : null)),
  /** Price in major units as typed ("49" or "49.90"); stored as cents. 0 = custom pricing. */
  price: z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, "Ingresá un precio como 49 o 49.90")
    .transform((v) => Math.round(Number(v) * 100)),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Código de moneda de 3 letras"),
  billing_interval: z.enum(["month", "year"]),
  max_members: optionalInt(1, 1_000_000),
  max_trainers: optionalInt(1, 100_000),
  /** One feature per line. */
  features: z
    .string()
    .max(2000)
    .transform((v) => v.split("\n").map((f) => f.trim()).filter(Boolean).slice(0, 20)),
  sort_order: z.coerce.number().int().min(0).max(1000),
  is_active: z.boolean(),
});

export const planActiveSchema = z.object({ planId: z.uuid(), active: z.boolean() });
