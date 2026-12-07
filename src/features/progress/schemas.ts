import { z } from "zod";

const optionalNum = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number({ error: `${label} must be a number` }).min(min, `${label}: ${min}–${max}`).max(max, `${label}: ${min}–${max}`).nullable(),
  );
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const bodyMetricSchema = z
  .object({
    gymId: z.uuid(),
    recorded_on: z.iso.date(),
    weight_kg: optionalNum(20, 400, "Weight"),
    body_fat_pct: optionalNum(2, 70, "Body fat"),
    chest_cm: optionalNum(30, 250, "Chest"),
    waist_cm: optionalNum(30, 250, "Waist"),
    hips_cm: optionalNum(30, 250, "Hips"),
    arm_cm: optionalNum(10, 100, "Arm"),
    thigh_cm: optionalNum(20, 150, "Thigh"),
    notes: optionalText(500),
  })
  .refine(
    (v) => [v.weight_kg, v.body_fat_pct, v.chest_cm, v.waist_cm, v.hips_cm, v.arm_cm, v.thigh_cm].some((x) => x !== null),
    { path: ["weight_kg"], message: "Enter at least one measurement" },
  );

export const goalSchema = z.object({
  gymId: z.uuid(),
  goalId: z.uuid().optional(),
  title: z.string().trim().min(2, "Describe your goal").max(120),
  target_value: optionalNum(0, 999999, "Target"),
  unit: optionalText(20),
  due_on: z.iso.date().nullable().optional().or(z.literal("").transform(() => null)),
});

export const goalStatusSchema = z.object({
  gymId: z.uuid(),
  id: z.uuid(),
  status: z.enum(["active", "achieved", "abandoned"]),
});

export const idSchema = z.object({ gymId: z.uuid(), id: z.uuid() });
