import { z } from "@/lib/zod";

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const GENDERS = ["female", "male", "non_binary", "prefer_not_to_say"] as const;

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Ingresá tu nombre").max(120),
  avatar_url: z
    .string()
    .trim()
    .max(1024)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https:\/\//.test(v), "URL de imagen no válida"),
  phone: optionalText(40),
  birth_date: z.iso.date().nullable().optional().or(z.literal("").transform(() => null)),
  gender: z.enum(GENDERS).nullable().optional().or(z.literal("").transform(() => null)),
  height_cm: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number({ error: "La altura tiene que ser un número" }).min(50, "Altura: 50–260 cm").max(260, "Altura: 50–260 cm").nullable(),
  ),
  fitness_goals: optionalText(1000),
});

export const notificationPrefsSchema = z.object({
  announcements: z.boolean(),
  challenges: z.boolean(),
  workouts: z.boolean(),
});
