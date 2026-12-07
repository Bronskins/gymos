"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env, isSupabaseConfigured } from "@/lib/env";
import { runAction, type ActionResult } from "@/lib/actions";
import { safeNext } from "@/lib/safe-redirect";
import { newPasswordSchema, resetRequestSchema, signInSchema, signUpSchema } from "./schemas";

function notConfigured(): ActionResult<never> {
  return { ok: false, error: "GymOS is not connected to Supabase yet. See the setup instructions on the home page." };
}

export async function signIn(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  if (!isSupabaseConfigured()) return notConfigured();
  return runAction(signInSchema, input, async ({ email, password, next }) => {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw { code: "P0001", message: error.code === "email_not_confirmed" ? "Please confirm your email first." : "Invalid email or password." };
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
      throw { code: "P0001", message: error.code === "user_already_exists" ? "An account with this email already exists." : error.message };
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
    "If an account exists for that email, a reset link is on its way.",
  );
}

export async function updatePassword(input: unknown): Promise<ActionResult<null>> {
  return runAction(
    newPasswordSchema,
    input,
    async ({ password }) => {
      const supabase = await createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw { code: "P0001", message: error.message };
      return null;
    },
    "Password updated.",
  );
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
