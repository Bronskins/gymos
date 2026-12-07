/**
 * Environment access. Only NEXT_PUBLIC_* values are read here, so this module is safe on
 * both server and client. GymOS never needs the Supabase service-role key at runtime:
 * every privileged operation runs as a SECURITY DEFINER database function that performs
 * its own authorization.
 */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey && /^https?:\/\//.test(env.supabaseUrl));
}
