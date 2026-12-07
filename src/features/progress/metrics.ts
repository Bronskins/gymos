import { formatNumber } from "@/lib/format";

export const METRIC_FIELDS = [
  { key: "weight_kg", label: "Weight", unit: "kg", step: "0.1" },
  { key: "body_fat_pct", label: "Body fat", unit: "%", step: "0.1" },
  { key: "chest_cm", label: "Chest", unit: "cm", step: "0.5" },
  { key: "waist_cm", label: "Waist", unit: "cm", step: "0.5" },
  { key: "hips_cm", label: "Hips", unit: "cm", step: "0.5" },
  { key: "arm_cm", label: "Arm", unit: "cm", step: "0.5" },
  { key: "thigh_cm", label: "Thigh", unit: "cm", step: "0.5" },
] as const;

export type MetricValues = Record<(typeof METRIC_FIELDS)[number]["key"], number | null>;

/** "Weight 80 kg · Waist 85 cm" — only the values that were measured. */
export function metricSummary(m: MetricValues) {
  return METRIC_FIELDS.filter((f) => m[f.key] !== null)
    .map((f) => `${f.label} ${formatNumber(m[f.key])}${f.unit === "%" ? "%" : ` ${f.unit}`}`)
    .join(" · ");
}
