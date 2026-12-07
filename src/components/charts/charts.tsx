"use client";

/**
 * Single-series charts (one brand hue, so no categorical palette is involved).
 * Specs: thin marks, 4px rounded data-ends on bars, 2px lines, recessive grid,
 * hover tooltip on every mark, text in text tokens (never series colour).
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Point = { label: string; value: number | null; tooltipLabel?: string };

const AXIS = { stroke: "transparent", tick: { fill: "#71717A", fontSize: 11 }, tickLine: false, axisLine: false } as const;

function ChartTooltip({ active, payload, unit }: { active?: boolean; payload?: { payload: Point; value: number }[]; unit: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="rounded-lg border border-white/10 bg-popover/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="text-muted-foreground">{p.payload.tooltipLabel ?? p.payload.label}</div>
      <div className="tabular mt-0.5 text-sm font-semibold text-foreground">
        {p.value?.toLocaleString("es-AR")} <span className="font-normal text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}

export function BarTrend({ data, unit, height = 220, ariaLabel }: { data: Point[]; unit: string; height?: number; ariaLabel: string }) {
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }} barCategoryGap={3}>
          <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
          <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...AXIS} allowDecimals={false} width={44} />
          <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<ChartTooltip unit={unit} />} />
          <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LineTrend({ data, unit, height = 220, ariaLabel }: { data: Point[]; unit: string; height?: number; ariaLabel: string }) {
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  const min = values.length ? Math.floor(Math.min(...values) - 1) : 0;
  const max = values.length ? Math.ceil(Math.max(...values) + 1) : 1;
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="gymos-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
          <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...AXIS} domain={[min, max]} width={44} />
          <Tooltip cursor={{ stroke: "rgba(255,255,255,0.2)", strokeWidth: 1 }} content={<ChartTooltip unit={unit} />} />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#gymos-area)"
            connectNulls
            dot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
