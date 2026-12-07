import { z } from "@/lib/zod";

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,46})[a-z0-9]$/, "De 3 a 48 caracteres: minúsculas, números y guiones");

export const createGymSchema = z.object({
  name: z.string().trim().min(2, "Ingresá el nombre de tu gimnasio").max(80),
  slug: slugSchema,
  timezone: z.string().min(1, "Elegí una zona horaria").max(64),
});

export const joinGymSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Ingresá el código de invitación de tu gimnasio")
    .max(32),
});

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Usá un color hexadecimal como #8B5CF6");
const optionalText = (max: number) =>
  z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable();

export const gymProfileSchema = z.object({
  gymId: z.uuid(),
  name: z.string().trim().min(2).max(80),
  description: optionalText(1000),
  email: z.union([z.email("Ingresá un email válido"), z.literal("")]).transform((v) => v || null).nullable(),
  phone: optionalText(40),
  website: optionalText(200),
  address: optionalText(200),
  city: optionalText(80),
  country: optionalText(80),
  timezone: z.string().min(1).max(64),
  brand_primary: hex,
  brand_secondary: hex,
  logo_url: optionalText(1024),
  cover_url: optionalText(1024),
});

export const gymSettingsSchema = z
  .object({
    gymId: z.uuid(),
    inactivity_warning_days: z.coerce.number().int().min(1).max(365),
    inactivity_alert_days: z.coerce.number().int().min(2).max(365),
    weekly_visit_target: z.coerce.number().int().min(1).max(7),
    qr_token_ttl_seconds: z.coerce.number().int().min(15).max(600),
    units: z.enum(["metric", "imperial"]),
  })
  .refine((v) => v.inactivity_alert_days > v.inactivity_warning_days, {
    path: ["inactivity_alert_days"],
    message: "El umbral de seguimiento tiene que ser mayor que el de riesgo",
  });

export const pointRulesSchema = z.object({
  gymId: z.uuid(),
  rules: z.array(
    z.object({
      event_type: z.enum(["attendance", "workout_completed", "weekly_streak", "challenge_completed"]),
      points: z.coerce.number().int().min(0).max(10000),
      is_active: z.boolean(),
    }),
  ),
});
