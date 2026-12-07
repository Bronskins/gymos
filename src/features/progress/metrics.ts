import { formatNumber } from "@/lib/format";

export const METRIC_FIELDS = [
  { key: "weight_kg", label: "Peso", unit: "kg", step: "0.1" },
  { key: "body_fat_pct", label: "Grasa corporal", unit: "%", step: "0.1" },
  { key: "chest_cm", label: "Pecho", unit: "cm", step: "0.5" },
  { key: "waist_cm", label: "Cintura", unit: "cm", step: "0.5" },
  { key: "hips_cm", label: "Cadera", unit: "cm", step: "0.5" },
  { key: "arm_cm", label: "Brazo", unit: "cm", step: "0.5" },
  { key: "thigh_cm", label: "Muslo", unit: "cm", step: "0.5" },
] as const;

export type MetricValues = Record<(typeof METRIC_FIELDS)[number]["key"], number | null>;

/** "Weight 80 kg · Waist 85 cm" — only the values that were measured. */
export function metricSummary(m: MetricValues) {
  return METRIC_FIELDS.filter((f) => m[f.key] !== null)
    .map((f) => `${f.label} ${formatNumber(m[f.key])}${f.unit === "%" ? "%" : ` ${f.unit}`}`)
    .join(" · ");
}
