import type { SubscriptionStatus } from "@/lib/supabase/database.types";

export const SUBSCRIPTION_LABELS: Record<SubscriptionStatus, string> = {
  trialing: "En prueba",
  active: "Activa",
  past_due: "Pago vencido",
  canceled: "Cancelada",
  incomplete: "Incompleta",
};
