import "server-only";
import { z } from "zod";

export type ActionResult<T = null> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null };

/**
 * Maps database errors to safe, user-facing messages. Business-rule errors raised by our
 * SQL functions (SQLSTATE P0001) carry human-readable messages and are passed through;
 * everything else is logged server-side and replaced with a generic message.
 */
export function toUserMessage(error: unknown): string {
  const e = (error ?? {}) as DbError;
  switch (e.code) {
    case "P0001":
      return e.message ?? "The request could not be completed.";
    case "42501":
      return e.message && !/permission denied|row-level security/i.test(e.message)
        ? e.message
        : "You don't have permission to do that.";
    case "23505":
      return "That already exists.";
    case "23503":
      return "This item is linked to other data and can't be changed that way.";
    case "23514":
    case "22P02":
      return "Some of the values are not valid.";
    default:
      console.error("[GymOS action error]", error);
      return "Something went wrong. Please try again.";
  }
}

export function fail(error: unknown): ActionResult<never> {
  return { ok: false, error: toUserMessage(error) };
}

/** Validate input with Zod, run the handler, and normalise errors into an ActionResult. */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  handler: (data: z.infer<S>) => Promise<T>,
  successMessage?: string,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }
  try {
    const data = await handler(parsed.data);
    return { ok: true, data, message: successMessage };
  } catch (error) {
    // Let Next.js redirects/notFound propagate.
    if (error && typeof error === "object" && "digest" in error) throw error;
    return fail(error);
  }
}

/** Throw a Supabase error so runAction can translate it. */
export function check<R extends { data: unknown; error: unknown }>(result: R): NonNullable<R["data"]> {
  if (result.error) throw result.error;
  return result.data as NonNullable<R["data"]>;
}
