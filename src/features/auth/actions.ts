"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env, isSupabaseConfigured } from "@/lib/env";
import { runAction, type ActionResult } from "@/lib/actions";
import { safeNext } from "@/lib/safe-redirect";
import { newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema } from "./schemas";

/** Spanish text for Supabase Auth errors; falls back to a generic message instead of English. */
function authMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "Ya existe una cuenta con ese email.";
    case "weak_password":
      return "La contraseña es muy débil. Usá al menos 8 caracteres, con letras y números.";
    case "same_password":
      return "La contraseña nueva tiene que ser distinta de la actual.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Demasiados intentos. Esperá unos minutos y probá de nuevo.";
    case "email_address_invalid":
      return "Ese email no es válido.";
    case "signup_disabled":
      return "Los registros están deshabilitados por el momento.";
    default:
      return "No se pudo completar la acción. Probá de nuevo.";
  }
}

function notConfigured(): ActionResult<never> {
  return { ok: false, error: "GymOS todavía no está conectado a Supabase. Mirá las instrucciones de configuración en la página de inicio." };
}

export async function signIn(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  if (!isSupabaseConfigured()) return notConfigured();
  return runAction(signInSchema, input, async ({ email, password, next }) => {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw { code: "P0001", message: error.code === "email_not_confirmed" ? "Primero confirmá tu email." : "Email o contraseña incorrectos." };
    }
    return { redirectTo: safeNext(next) };
  });
}

export async function signUp(input: unknown): Promise<ActionResult<{ redirectTo: string | null }>> {
  if (!isSupabaseConfigured()) return notConfigured();
  return runAction(signUpSchema, input, async ({ fullName, email, password, next }) => {
    const supabase = await createClient();
    const destination = safeNext(next, "/onboarding");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${env.siteUrl}/auth/callback?next=${encodeURIComponent(destination)}`,
      },
    });
    if (error) {
      throw { code: "P0001", message: authMessage(error) };
    }
    // If email confirmation is disabled Supabase returns a session immediately.
    return { redirectTo: data.session ? destination : null };
  });
}

export async function requestPasswordReset(input: unknown): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured()) return notConfigured();
  return runAction(
    resetRequestSchema,
    input,
    async ({ email }) => {
      const supabase = await createClient();
      // Always succeed from the user's perspective to avoid account enumeration.
      await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/auth/callback?next=/account/password` });
      return null;
    },
    "Si existe una cuenta con ese email, te enviamos un enlace para restablecer la contraseña.",
  );
}

export async function updatePassword(input: unknown): Promise<ActionResult<null>> {
  return runAction(
    newPasswordSchema,
    input,
    async ({ password }) => {
      const supabase = await createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw { code: "P0001", message: authMessage(error) };
      return null;
    },
    "Contraseña actualizada.",
  );
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
