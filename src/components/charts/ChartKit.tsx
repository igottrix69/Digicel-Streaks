"use client";

import * as React from "react";
import { fmtInt } from "@/lib/analytics/format";

/** Theme-aware chart colors — plain CSS vars; SVG paints resolve them live. */
export const C = {
  k3: "var(--chart-k3)",
  k5: "var(--chart-k5)",
  combined: "var(--chart-combined)",
  grid: "var(--chart-grid)",
  axis: "var(--chart-axis)",
  brand: "var(--brand)",
  navy: "var(--navy)",
  success: "var(--success)",
  danger: "var(--danger)",
  warning: "var(--warning)",
} as const;

/** Categorical palette for breakdown charts (bonus types, error reasons…). */
export const CATEGORICAL = [
  "var(--chart-k3)",
  "var(--chart-k5)",
  "var(--chart-combined)",
  "var(--warning)",
  "#8b5cf6",
  "#ec4899",
  "#f97316",
  "#0ea5e9",
  "#84cc16",
  "#64748b",
];

export const axisProps = {
  stroke: C.axis,
  tick: { fill: C.axis, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: C.grid },
} as const;

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  stroke?: string;
  fill?: string;
  payload?: Record<string, unknown>;
  dataKey?: string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  formatter?: (value: number | string | undefined, entry: TooltipEntry) => React.ReactNode;
  labelFormatter?: (label: string | number | undefined) => React.ReactNode;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="pointer-events-none rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-card-hover">
      {label !== undefined && (
        <div className="mb-1.5 font-bold">
          {labelFormatter ? labelFormatter(label) : label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: p.color || p.stroke || p.fill || C.axis }}
            />
            {p.name != null && <span className="text-muted-foreground">{p.name}</span>}
            <span className="ml-auto pl-3 font-semibold tabular-nums">
              {formatter ? formatter(p.value, p) : fmtInt(Number(p.value))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
