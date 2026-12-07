import { z } from "@/lib/zod";

export const signInSchema = z.object({
  email: z.email("Ingresá un email válido").trim().toLowerCase(),
  password: z.string().min(1, "Ingresá tu contraseña"),
  next: z.string().optional(),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Ingresá tu nombre completo").max(120),
  email: z.email("Ingresá un email válido").trim().toLowerCase(),
  password: z
    .string()
    .min(8, "Usá al menos 8 caracteres")
    .max(72, "Usá como máximo 72 caracteres")
    .regex(/[A-Za-z]/, "Incluí al menos una letra")
    .regex(/[0-9]/, "Incluí al menos un número"),
  next: z.string().optional(),
});

export const resetRequestSchema = z.object({ email: z.email("Ingresá un email válido").trim().toLowerCase() });
export const newPasswordSchema = signUpSchema.pick({ password: true });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
