/** Spanish display labels for workout enums. Plain module: safe to import from server and client code. */
export const CATEGORY_LABELS: Record<string, string> = {
  all: "Todos",
  strength: "Fuerza",
  cardio: "Cardio",
  mobility: "Movilidad",
  core: "Core",
  plyometrics: "Pliometría",
  other: "Otro",
};

export const LEVEL_LABELS: Record<string, string> = {
  beginner: "Principiante",
  intermediate: "Intermedio",
  advanced: "Avanzado",
};

export const categoryLabel = (c: string | null | undefined) => (c ? (CATEGORY_LABELS[c] ?? c) : "");
export const levelLabel = (l: string | null | undefined) => (l ? (LEVEL_LABELS[l] ?? l) : "");
