import type { PointsTransactionRow } from "@/lib/supabase/database.types";

export const POINT_EVENT_LABELS: Record<PointsTransactionRow["event_type"], string> = {
  attendance: "Ingreso al gimnasio",
  workout_completed: "Entrenamiento terminado",
  weekly_streak: "Meta semanal cumplida",
  challenge_completed: "Desafío completado",
  reward_redemption: "Premio canjeado",
  reward_refund: "Canje devuelto",
  manual_adjustment: "Ajuste del staff",
};
