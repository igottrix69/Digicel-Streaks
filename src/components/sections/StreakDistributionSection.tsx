"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { fmtCompact, fmtInt, fmtPct } from "@/lib/analytics/format";
import { ChartCard, EmptyState, KpiCard, SectionCaption } from "@/components/common";
import { Segmented } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";
import type { Scope } from "@/lib/analytics/types";

// Shade each successive streak length a little lighter for a clear decay feel.
const BAR_COLORS = ["#e3001b", "#e3331f", "#e35a2f", "#d98a1f", "#1f8f5a", "#1a63c4"];

export function StreakDistributionSection() {
  const { analytics, empty } = useAnalytics();
  const [scope, setScope] = React.useState<Scope>("combined");

  if (empty) return <EmptyState />;

  const dist = analytics.distribution[scope];
  const peak = dist.buckets[0]?.customers ?? 0;
  const reachedD3 = dist.buckets.find((b) => b.bucket === 3)?.cumulativePct ?? 0;

  return (
    <div className="space-y-5">
      <SectionCaption>
        How many customers reached each maximum consecutive-streak length — the natural drop-off from
        Day 1 onward. Longer runs mean stickier engagement.
      </SectionCaption>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Customers (scope)" value={fmtInt(dist.totalCustomers)} accent="navy" />
        <KpiCard
          label="Reached ≥ Day 3"
          value={fmtPct(reachedD3)}
          sub="share with a 3-day consecutive run"
          accent="brand"
        />
        <KpiCard
          label="Peak bucket"
          value={fmtInt(peak)}
          sub={dist.buckets[0]?.label}
          accent="success"
        />
      </div>

      <ChartCard
        title="Max consecutive streak distribution"
        description="Customers by their longest unbroken run of purchase days"
        actions={
          <Segmented
            ariaLabel="Campaign scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "combined", label: "Combined" },
              { value: "K3", label: "K3" },
              { value: "K5", label: "K5" },
            ]}
          />
        }
        caption="Max consecutive streak per MSISDN = the longest run of consecutive campaign days with a SUCCESS."
      >
        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dist.buckets} margin={{ top: 20, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} width={46} />
              <Tooltip
                cursor={{ fill: "var(--subtle)" }}
                content={
                  <ChartTooltip
                    formatter={(value) => `${fmtInt(Number(value))} customers`}
                  />
                }
              />
              <Bar dataKey="customers" name="Customers" radius={[6, 6, 0, 0]} maxBarSize={90}>
                {dist.buckets.map((b, i) => (
                  <Cell key={b.bucket} fill={BAR_COLORS[i] ?? C.k3} />
                ))}
                <LabelList
                  dataKey="customers"
                  position="top"
                  formatter={(v: number) => fmtCompact(v)}
                  style={{ fill: "var(--muted-foreground)", fontSize: 11, fontWeight: 600 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Streak length table" description="Read cumulative % as 'reached at least Day N'">
        <Table>
          <THead>
            <TR>
              <TH>Streak length</TH>
              <TH className="text-right">Customers</TH>
              <TH className="text-right">% of total unique</TH>
              <TH className="text-right">Cumulative % (≥)</TH>
            </TR>
          </THead>
          <TBody>
            {dist.buckets.map((b) => (
              <TR key={b.bucket}>
                <TD className="font-medium">{b.label}</TD>
                <TD className="text-right">{fmtInt(b.customers)}</TD>
                <TD className="text-right">{fmtPct(b.pctOfTotal)}</TD>
                <TD className="text-right font-semibold">{fmtPct(b.cumulativePct)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
