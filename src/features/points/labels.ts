import type { PointsTransactionRow } from "@/lib/supabase/database.types";

export const POINT_EVENT_LABELS: Record<PointsTransactionRow["event_type"], string> = {
  attendance: "Gym check-in",
  workout_completed: "Workout completed",
  weekly_streak: "Weekly target reached",
  challenge_completed: "Challenge completed",
  reward_redemption: "Reward redeemed",
  reward_refund: "Redemption refunded",
  manual_adjustment: "Adjustment by staff",
};
