/** Only allow same-origin relative paths as post-login destinations (prevents open redirects). */
export function safeNext(next: unknown, fallback = "/gyms"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
