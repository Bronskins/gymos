import { z } from "@/lib/zod";

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const optionalUrl = z
  .string()
  .trim()
  .max(1024)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https:\/\//.test(v), "Usá un enlace https://");
const optionalInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(min).max(max).nullable());
const optionalNum = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().min(min).max(max).nullable());

export const CATEGORIES = ["strength", "cardio", "mobility", "core", "plyometrics", "other"] as const;
export const LEVELS = ["beginner", "intermediate", "advanced"] as const;

export const exerciseSchema = z.object({
  gymId: z.uuid(),
  exerciseId: z.uuid().optional(),
  name: z.string().trim().min(2, "El nombre es obligatorio").max(100),
  category: z.enum(CATEGORIES),
  muscle_group: optionalText(60),
  equipment: optionalText(60),
  description: optionalText(2000),
  instructions: optionalText(4000),
  image_url: optionalUrl,
  video_url: optionalUrl,
});

export const templateExerciseSchema = z
  .object({
    exercise_id: z.uuid(),
    sets: z.coerce.number().int().min(1).max(20),
    reps_min: optionalInt(1, 200),
    reps_max: optionalInt(1, 200),
    rest_seconds: optionalInt(0, 900),
    target_weight_kg: optionalNum(0, 1000),
    duration_seconds: optionalInt(1, 14400),
    notes: optionalText(500),
  })
  .refine((e) => e.reps_min === null || e.reps_max === null || e.reps_max >= e.reps_min, {
    path: ["reps_max"],
    message: "Las repeticiones máximas tienen que ser ≥ las mínimas",
  });

export const templateSchema = z.object({
  gymId: z.uuid(),
  templateId: z.uuid().nullable(),
  name: z.string().trim().min(2, "El nombre es obligatorio").max(100),
  description: optionalText(2000),
  level: z.enum(LEVELS),
  goal: optionalText(60),
  estimated_minutes: optionalInt(5, 300),
  exercises: z.array(templateExerciseSchema).min(1, "Agregá al menos un ejercicio").max(60),
});

export const assignSchema = z
  .object({
    gymId: z.uuid(),
    templateId: z.uuid(),
    memberIds: z.array(z.uuid()).min(1, "Elegí al menos un socio").max(500),
    starts_on: z.iso.date(),
    ends_on: z.iso.date().nullable(),
    days_of_week: z.array(z.number().int().min(0).max(6)).max(7),
    notes: optionalText(1000),
  })
  .refine((v) => !v.ends_on || v.ends_on >= v.starts_on, { path: ["ends_on"], message: "La fecha de fin tiene que ser posterior a la de inicio" });

export const idSchema = z.object({ gymId: z.uuid(), id: z.uuid() });

export const startSessionSchema = z.object({
  gymId: z.uuid(),
  assignedWorkoutId: z.uuid().nullable(),
  title: z.string().trim().min(1).max(100).optional(),
});

export const logSetSchema = z
  .object({
    gymId: z.uuid(),
    sessionId: z.uuid(),
    exerciseId: z.uuid(),
    reps: optionalInt(0, 1000),
    weight_kg: optionalNum(0, 1000),
    duration_seconds: optionalInt(0, 86400),
  })
  .refine((v) => v.reps !== null || v.duration_seconds !== null, { path: ["reps"], message: "Ingresá repeticiones o una duración" });

export const completeSessionSchema = z.object({
  gymId: z.uuid(),
  sessionId: z.uuid(),
  perceived_effort: optionalInt(1, 10),
  notes: optionalText(2000),
});
