import type { SubscriptionStatus } from "@/lib/supabase/database.types";

export const SUBSCRIPTION_LABELS: Record<SubscriptionStatus, string> = {
  trialing: "Trialing",
  active: "Active",
  past_due: "Past due",
  canceled: "Canceled",
  incomplete: "Incomplete",
};
