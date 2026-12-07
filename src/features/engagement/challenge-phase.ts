/** Lifecycle of a challenge relative to the gym's local date (YYYY-MM-DD strings compare lexically). */
export type ChallengePhase = "draft" | "upcoming" | "running" | "ended";

export function challengePhase(c: { is_published: boolean; starts_on: string; ends_on: string }, today: string): ChallengePhase {
  if (!c.is_published) return "draft";
  if (c.starts_on > today) return "upcoming";
  if (c.ends_on < today) return "ended";
  return "running";
}

export const PHASE_META = {
  running: { heading: "En curso", label: "En curso", tone: "success" },
  upcoming: { heading: "Próximos", label: "Próximo", tone: "brand" },
  draft: { heading: "Borradores", label: "Borrador", tone: "neutral" },
  ended: { heading: "Terminados", label: "Terminado", tone: "neutral" },
} as const;

export const METRIC_OPTIONS = {
  attendance: { label: "Visitas al gimnasio", unit: "visitas", hint: "Se cuentan automáticamente los ingresos entre la fecha de inicio y la de fin." },
  workouts: { label: "Entrenamientos terminados", unit: "entrenamientos", hint: "Se cuentan automáticamente: uno por cada día con un entrenamiento terminado." },
  manual: { label: "Registrado por el staff", unit: "puntos", hint: "Actualizás a mano el progreso de cada participante." },
} as const;
