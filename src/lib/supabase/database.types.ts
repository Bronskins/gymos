/**
 * Database types for supabase-js.
 *
 * Hand-maintained to mirror supabase/migrations until a Supabase project is linked.
 * Once linked, replace with generated types:  npm run db:types
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type GymRole = "owner" | "admin" | "trainer" | "member";
export type MembershipStatus = "active" | "inactive" | "suspended" | "pending";
export type GymStatus = "trial" | "active" | "suspended" | "archived";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "incomplete";

type Rel = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

/** Insert requires `Req` keys; every other column is optional (DB defaults). */
type Table<Row, Req extends keyof Row, R extends Rel[] = []> = {
  Row: Row;
  Insert: Pick<Row, Req> & Partial<Omit<Row, Req>>;
  Update: Partial<Row>;
  Relationships: R;
};

type Ts = string;
type Uuid = string;

export type ProfileRow = { id: Uuid; full_name: string; avatar_url: string | null; created_at: Ts; updated_at: Ts };
export type ProfileDetailsRow = {
  user_id: Uuid; email: string | null; phone: string | null; birth_date: string | null;
  gender: "female" | "male" | "non_binary" | "prefer_not_to_say" | null; height_cm: number | null;
  fitness_goals: string | null; notification_prefs: Json; created_at: Ts; updated_at: Ts;
};
export type SubscriptionPlanRow = {
  id: Uuid; code: string; name: string; description: string | null; price_cents: number; currency: string;
  billing_interval: "month" | "year"; max_members: number | null; max_trainers: number | null; features: string[];
  is_active: boolean; sort_order: number; created_at: Ts; updated_at: Ts;
};
export type GymRow = {
  id: Uuid; slug: string; name: string; status: GymStatus; description: string | null; logo_url: string | null;
  cover_url: string | null; brand_primary: string; brand_secondary: string; email: string | null; phone: string | null;
  website: string | null; address: string | null; city: string | null; country: string | null; timezone: string;
  created_by: Uuid | null; created_at: Ts; updated_at: Ts;
};
export type GymSettingsRow = {
  gym_id: Uuid; inactivity_warning_days: number; inactivity_alert_days: number; weekly_visit_target: number;
  qr_token_ttl_seconds: number; units: "metric" | "imperial"; created_at: Ts; updated_at: Ts;
};
export type SubscriptionRow = {
  id: Uuid; gym_id: Uuid; plan_id: Uuid; status: SubscriptionStatus; trial_ends_at: Ts | null;
  current_period_start: Ts | null; current_period_end: Ts | null; cancel_at_period_end: boolean; provider: string | null;
  provider_customer_id: string | null; provider_subscription_id: string | null; created_at: Ts; updated_at: Ts;
};
export type MembershipPlanRow = {
  id: Uuid; gym_id: Uuid; name: string; description: string | null; price_cents: number; currency: string;
  duration_days: number; is_active: boolean; created_at: Ts; updated_at: Ts;
};
export type GymMembershipRow = {
  id: Uuid; gym_id: Uuid; user_id: Uuid; role: GymRole; status: MembershipStatus; permissions: string[];
  membership_plan_id: Uuid | null; joined_at: Ts; expires_at: Ts | null; notes: string | null; created_at: Ts; updated_at: Ts;
};
export type GymInviteRow = {
  id: Uuid; gym_id: Uuid; code: string; role: GymRole; label: string | null; max_uses: number | null; use_count: number;
  expires_at: Ts | null; revoked_at: Ts | null; created_by: Uuid | null; created_at: Ts;
};
export type TrainerProfileRow = {
  id: Uuid; gym_id: Uuid; user_id: Uuid; bio: string | null; specialties: string[]; certifications: string | null;
  is_accepting_clients: boolean; created_at: Ts; updated_at: Ts;
};
export type TrainerAssignmentRow = { id: Uuid; gym_id: Uuid; trainer_id: Uuid; member_id: Uuid; assigned_by: Uuid | null; created_at: Ts };
export type AuditLogRow = {
  id: Uuid; gym_id: Uuid | null; actor_id: Uuid | null; action: string; entity_type: string; entity_id: Uuid | null;
  metadata: Json; created_at: Ts;
};
export type ExerciseCategory = "strength" | "cardio" | "mobility" | "core" | "plyometrics" | "other";
export type ExerciseRow = {
  id: Uuid; gym_id: Uuid | null; name: string; description: string | null; instructions: string | null;
  category: ExerciseCategory; muscle_group: string | null; equipment: string | null; image_url: string | null;
  video_url: string | null; is_archived: boolean; created_by: Uuid | null; created_at: Ts; updated_at: Ts;
};
export type WorkoutLevel = "beginner" | "intermediate" | "advanced";
export type WorkoutTemplateRow = {
  id: Uuid; gym_id: Uuid; name: string; description: string | null; level: WorkoutLevel; goal: string | null;
  estimated_minutes: number | null; is_archived: boolean; created_by: Uuid | null; created_at: Ts; updated_at: Ts;
};
export type WorkoutTemplateExerciseRow = {
  id: Uuid; gym_id: Uuid; template_id: Uuid; exercise_id: Uuid; position: number; sets: number; reps_min: number | null;
  reps_max: number | null; rest_seconds: number | null; target_weight_kg: number | null; duration_seconds: number | null;
  notes: string | null; created_at: Ts; updated_at: Ts;
};
export type AssignedWorkoutRow = {
  id: Uuid; gym_id: Uuid; template_id: Uuid; member_id: Uuid; assigned_by: Uuid | null; starts_on: string;
  ends_on: string | null; days_of_week: number[]; notes: string | null; status: "active" | "paused" | "completed" | "archived";
  created_at: Ts; updated_at: Ts;
};
export type WorkoutSessionRow = {
  id: Uuid; gym_id: Uuid; member_id: Uuid; template_id: Uuid | null; assigned_workout_id: Uuid | null; title: string;
  status: "in_progress" | "completed" | "abandoned"; started_at: Ts; completed_at: Ts | null; perceived_effort: number | null;
  notes: string | null; created_at: Ts; updated_at: Ts;
};
export type WorkoutSessionSetRow = {
  id: Uuid; gym_id: Uuid; session_id: Uuid; exercise_id: Uuid; set_number: number; reps: number | null;
  weight_kg: number | null; duration_seconds: number | null; created_at: Ts;
};
export type BodyMetricRow = {
  id: Uuid; gym_id: Uuid; member_id: Uuid; recorded_on: string; weight_kg: number | null; body_fat_pct: number | null;
  chest_cm: number | null; waist_cm: number | null; hips_cm: number | null; arm_cm: number | null; thigh_cm: number | null;
  notes: string | null; created_at: Ts;
};
export type MemberGoalRow = {
  id: Uuid; gym_id: Uuid; member_id: Uuid; title: string; target_value: number | null; unit: string | null;
  due_on: string | null; status: "active" | "achieved" | "abandoned"; created_at: Ts; updated_at: Ts;
};
export type AttendanceRow = {
  id: Uuid; gym_id: Uuid; member_id: Uuid; checked_in_at: Ts; local_date: string; method: "qr" | "manual" | "device";
  token_nonce: string | null; recorded_by: Uuid | null; created_at: Ts;
};
export type PointEventType = "attendance" | "workout_completed" | "weekly_streak" | "challenge_completed";
export type PointRuleRow = { gym_id: Uuid; event_type: PointEventType; points: number; is_active: boolean; updated_at: Ts };
export type PointsTransactionRow = {
  id: Uuid; gym_id: Uuid; member_id: Uuid; amount: number;
  event_type: PointEventType | "reward_redemption" | "reward_refund" | "manual_adjustment";
  source_id: Uuid | null; idempotency_key: string; note: string | null; created_by: Uuid | null; created_at: Ts;
};
export type ChallengeRow = {
  id: Uuid; gym_id: Uuid; title: string; description: string | null; scope: "individual" | "group";
  metric: "attendance" | "workouts" | "manual"; target_value: number; starts_on: string; ends_on: string;
  points_reward: number; is_published: boolean; completed_at: Ts | null; created_by: Uuid | null; created_at: Ts; updated_at: Ts;
};
export type ChallengeParticipantRow = {
  id: Uuid; gym_id: Uuid; challenge_id: Uuid; member_id: Uuid; progress: number; completed_at: Ts | null; joined_at: Ts;
};
export type RewardRow = {
  id: Uuid; gym_id: Uuid; name: string; description: string | null; image_url: string | null; points_cost: number;
  stock: number | null; is_active: boolean; created_at: Ts; updated_at: Ts;
};
export type RewardRedemptionRow = {
  id: Uuid; gym_id: Uuid; reward_id: Uuid; member_id: Uuid; points_cost: number;
  status: "pending" | "approved" | "fulfilled" | "rejected"; reviewed_by: Uuid | null; reviewed_at: Ts | null;
  notes: string | null; created_at: Ts; updated_at: Ts;
};
export type AnnouncementRow = {
  id: Uuid; gym_id: Uuid; title: string; body: string; audience: "all" | "members" | "staff"; is_pinned: boolean;
  published_at: Ts; created_by: Uuid | null; created_at: Ts; updated_at: Ts;
};
export type CommunityPostRow = {
  id: Uuid; gym_id: Uuid; author_id: Uuid; kind: "post" | "achievement" | "event"; body: string; event_at: Ts | null;
  is_hidden: boolean; created_at: Ts; updated_at: Ts;
};
export type NotificationRow = {
  id: Uuid; gym_id: Uuid | null; user_id: Uuid; type: string; title: string; body: string | null; link: string | null;
  read_at: Ts | null; created_at: Ts;
};

type R<N extends string, C extends string, T extends string> = {
  foreignKeyName: N; columns: [C]; isOneToOne: false; referencedRelation: T; referencedColumns: ["id"];
};

export type MemberActivity = "active" | "new" | "at_risk" | "follow_up" | "inactive_membership";

export type Database = {
  __InternalSupabase: { PostgrestVersion: "12" };
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id">;
      profile_details: Table<ProfileDetailsRow, "user_id">;
      platform_admins: Table<{ user_id: Uuid; created_at: Ts }, "user_id">;
      subscription_plans: Table<SubscriptionPlanRow, "code" | "name">;
      gyms: Table<GymRow, "slug" | "name">;
      gym_settings: Table<GymSettingsRow, "gym_id">;
      subscriptions: Table<SubscriptionRow, "gym_id" | "plan_id", [R<"subscriptions_plan_id_fkey", "plan_id", "subscription_plans">]>;
      membership_plans: Table<MembershipPlanRow, "gym_id" | "name">;
      gym_memberships: Table<GymMembershipRow, "gym_id" | "user_id", [
        R<"gym_memberships_user_id_fkey", "user_id", "profiles">,
        R<"gym_memberships_gym_id_fkey", "gym_id", "gyms">,
      ]>;
      gym_invites: Table<GymInviteRow, "gym_id">;
      trainer_profiles: Table<TrainerProfileRow, "gym_id" | "user_id">;
      trainer_assignments: Table<TrainerAssignmentRow, "gym_id" | "trainer_id" | "member_id">;
      audit_logs: Table<AuditLogRow, "action" | "entity_type">;
      exercises: Table<ExerciseRow, "name">;
      workout_templates: Table<WorkoutTemplateRow, "gym_id" | "name">;
      workout_template_exercises: Table<WorkoutTemplateExerciseRow, "gym_id" | "template_id" | "exercise_id", [
        R<"workout_template_exercises_exercise_id_fkey", "exercise_id", "exercises">,
      ]>;
      assigned_workouts: Table<AssignedWorkoutRow, "gym_id" | "template_id" | "member_id">;
      workout_sessions: Table<WorkoutSessionRow, "gym_id" | "member_id" | "title">;
      workout_session_sets: Table<WorkoutSessionSetRow, "gym_id" | "session_id" | "exercise_id" | "set_number", [
        R<"workout_session_sets_exercise_id_fkey", "exercise_id", "exercises">,
      ]>;
      body_metrics: Table<BodyMetricRow, "gym_id" | "member_id">;
      member_goals: Table<MemberGoalRow, "gym_id" | "member_id" | "title">;
      attendance_records: Table<AttendanceRow, "gym_id" | "member_id">;
      point_rules: Table<PointRuleRow, "gym_id" | "event_type" | "points">;
      points_transactions: Table<PointsTransactionRow, "gym_id" | "member_id" | "amount" | "event_type" | "idempotency_key">;
      challenges: Table<ChallengeRow, "gym_id" | "title" | "target_value" | "starts_on" | "ends_on">;
      challenge_participants: Table<ChallengeParticipantRow, "gym_id" | "challenge_id" | "member_id">;
      rewards: Table<RewardRow, "gym_id" | "name" | "points_cost">;
      reward_redemptions: Table<RewardRedemptionRow, "gym_id" | "reward_id" | "member_id" | "points_cost", [
        R<"reward_redemptions_reward_id_fkey", "reward_id", "rewards">,
      ]>;
      announcements: Table<AnnouncementRow, "gym_id" | "title" | "body">;
      community_posts: Table<CommunityPostRow, "gym_id" | "author_id" | "body">;
      notifications: Table<NotificationRow, "user_id" | "type" | "title">;
    };
    Views: {
      member_point_balances: {
        Row: { gym_id: Uuid; member_id: Uuid; balance: number; lifetime_earned: number };
        Relationships: [];
      };
    };
    Functions: {
      create_gym: { Args: { p_name: string; p_slug: string; p_timezone?: string }; Returns: Uuid };
      platform_create_gym: {
        Args: { p_name: string; p_slug: string; p_plan_code: string; p_timezone?: string };
        Returns: { gym_id: Uuid; invite_code: string }[];
      };
      preview_invite: {
        Args: { p_code: string };
        Returns: { gym_name: string; gym_slug: string; logo_url: string | null; role: GymRole; is_valid: boolean }[];
      };
      join_gym: { Args: { p_code: string }; Returns: Uuid };
      save_workout_template: { Args: { p_gym: Uuid; p_template: Uuid | null; p_data: Json; p_exercises: Json }; Returns: Uuid };
      issue_checkin_token: { Args: { p_gym: Uuid }; Returns: Json };
      check_in: { Args: { p_token: string }; Returns: Json };
      adjust_points: { Args: { p_gym: Uuid; p_member: Uuid; p_amount: number; p_note: string }; Returns: Uuid };
      redeem_reward: { Args: { p_reward: Uuid }; Returns: Uuid };
      review_redemption: { Args: { p_redemption: Uuid; p_status: string; p_notes?: string | null }; Returns: undefined };
      my_gym_stats: { Args: { p_gym: Uuid }; Returns: Json };
      my_progress: { Args: { p_gym: Uuid; p_weeks?: number }; Returns: Json };
      gym_leaderboard: {
        Args: { p_gym: Uuid; p_days?: number };
        Returns: { member_id: Uuid; full_name: string; avatar_url: string | null; points: number; rank: number }[];
      };
      challenge_leaderboard: {
        Args: { p_challenge: Uuid };
        Returns: { member_id: Uuid; full_name: string; avatar_url: string | null; progress: number; completed_at: Ts | null; rank: number }[];
      };
      member_activity: {
        Args: { p_gym: Uuid };
        Returns: {
          user_id: Uuid; full_name: string; avatar_url: string | null; email: string | null; role: GymRole;
          status: MembershipStatus; joined_at: Ts; last_visit: string | null; visits_30d: number;
          days_since_activity: number; activity: MemberActivity; trainer_ids: Uuid[];
        }[];
      };
      gym_overview: { Args: { p_gym: Uuid }; Returns: Json };
      gym_analytics: { Args: { p_gym: Uuid; p_days?: number }; Returns: Json };
      platform_overview: { Args: Record<string, never>; Returns: Json };
      platform_issue_owner_invite: { Args: { p_gym: Uuid }; Returns: string };
      platform_gyms: {
        Args: Record<string, never>;
        Returns: {
          id: Uuid; name: string; slug: string; status: GymStatus; created_at: Ts; plan_id: Uuid | null;
          plan_code: string | null; plan_name: string | null; subscription_status: SubscriptionStatus | null;
          trial_ends_at: Ts | null; current_period_end: Ts | null; member_count: number; trainer_count: number;
          checkins_30d: number; owner_id: Uuid | null; owner_name: string | null; owner_email: string | null;
        }[];
      };
    };
    Enums: {
      gym_role: GymRole;
      membership_status: MembershipStatus;
      gym_status: GymStatus;
      subscription_status: SubscriptionStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
