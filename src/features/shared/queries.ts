import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";

/** Name/avatar lookup for a set of users (RLS limits it to people sharing a gym). */
export async function getProfilesMap(supabase: ServerSupabase, ids: string[]) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Map<string, { full_name: string; avatar_url: string | null }>();
  const { data } = await supabase.from("profiles").select("id, full_name, avatar_url").in("id", unique);
  return new Map((data ?? []).map((p) => [p.id, { full_name: p.full_name, avatar_url: p.avatar_url }]));
}

export type GymOverview = {
  today: string;
  warning_days: number;
  alert_days: number;
  members_total: number;
  members_active_membership: number;
  members_engaged: number;
  members_at_risk: number;
  members_follow_up: number;
  members_inactive_membership: number;
  new_members_30d: number;
  trainers: number;
  attendance_today: number;
  attendance_month: number;
  attendance_30d: number;
  workouts_30d: number;
  retention_30d: number | null;
  daily_attendance: { date: string; visits: number }[];
  weekly_signups: { week: string; signups: number }[];
};

export type MyGymStats = {
  today: string;
  weekly_target: number;
  visits_this_week: number;
  visits_this_month: number;
  visits_total: number;
  checked_in_today: boolean;
  last_visit: string | null;
  week_streak: number;
  points_balance: number;
  workouts_this_week: number;
  workouts_total: number;
  week_days: { date: string; visited: boolean; workout: boolean }[];
};

export type GymAnalytics = {
  days: number;
  from: string;
  to: string;
  visits: number;
  unique_visitors: number;
  workouts: number;
  new_members: number;
  by_weekday: { dow: number; visits: number }[];
  by_hour: { hour: number; visits: number }[];
  weekly: { week: string; visits: number; visitors: number; workouts: number }[];
  points: { earned: number; adjusted: number; spent: number };
  redemptions: { pending: number; approved: number; fulfilled: number; rejected: number };
  challenges: { running: number; joins: number; completions: number };
  top_visitors: { member_id: string; full_name: string; avatar_url: string | null; visits: number }[];
};

export type PlatformOverview = {
  gyms_total: number;
  gyms_by_status: Partial<Record<"trial" | "active" | "suspended" | "archived", number>>;
  gyms_new_30d: number;
  members_total: number;
  trainers_total: number;
  checkins_30d: number;
  workouts_30d: number;
  mrr_cents: number;
  subscriptions_by_status: Partial<Record<"trialing" | "active" | "past_due" | "canceled" | "incomplete", number>>;
};
