"use client";

import * as React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { ENGAGEMENT_TARGET } from "@/lib/analytics/constants";
import { fmtInt, fmtPct } from "@/lib/analytics/format";
import { ChartCard, EmptyState, KpiCard, SectionCaption } from "@/components/common";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";

const pctTick = (v: number) => `${(v * 100).toFixed(1)}%`;

export function EngagementSection() {
  const { analytics, empty } = useAnalytics();
  if (empty) return <EmptyState />;

  const { days, totals, base } = analytics;
  const avgDaily =
    days.length > 0 ? days.reduce((s, d) => s + d.dailyEngagementPct, 0) / days.length : 0;
  const daysInBand = days.filter(
    (d) => d.dailyEngagementPct >= ENGAGEMENT_TARGET.min && d.dailyEngagementPct <= ENGAGEMENT_TARGET.max,
  ).length;

  const maxVal = Math.max(
    ENGAGEMENT_TARGET.max,
    ...days.map((d) => Math.max(d.dailyEngagementPct, d.runningReachPct)),
    0.01,
  );

  return (
    <div className="space-y-5">
      <SectionCaption>
        <strong>Daily engagement %</strong> = that day&apos;s unique purchasers ÷ eligible base
        ({fmtInt(base)}). <strong>Total reach %</strong> = all distinct purchasers to date ÷ base.
        These are different measures — never read as one.
      </SectionCaption>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total reach %"
          value={fmtPct(totals.reachPct)}
          sub={`${fmtInt(totals.uniquePurchasers)} distinct purchasers ÷ base`}
          accent="brand"
        />
        <KpiCard
          label="Avg daily engagement %"
          value={fmtPct(avgDaily)}
          sub="mean of daily unique ÷ base"
          accent="navy"
        />
        <KpiCard
          label="Days in 7–10% band"
          value={`${daysInBand} / ${days.length}`}
          sub="daily engagement within target"
          accent="success"
        />
      </div>

      <ChartCard
        title="Daily engagement vs running reach"
        description="Target band 7–10% shaded"
        caption="Solid = daily engagement % (per-day). Dashed = running total reach % (cumulative distinct ÷ base)."
      >
        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={days} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <defs />
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="dateLabel" {...axisProps} minTickGap={16} />
              <YAxis
                {...axisProps}
                tickFormatter={pctTick}
                width={52}
                domain={[0, Math.ceil(maxVal * 100) / 100]}
              />
              <ReferenceArea
                y1={ENGAGEMENT_TARGET.min}
                y2={ENGAGEMENT_TARGET.max}
                fill={C.success}
                fillOpacity={0.12}
                stroke={C.success}
                strokeOpacity={0.3}
                strokeDasharray="3 3"
                label={{ value: "Target 7–10%", position: "insideTopRight", fill: C.success, fontSize: 11 }}
              />
              <Tooltip
                content={<ChartTooltip formatter={(v) => fmtPct(Number(v))} />}
                cursor={{ stroke: C.axis, strokeDasharray: "4 4" }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="dailyEngagementPct"
                name="Daily engagement %"
                stroke={C.brand}
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="runningReachPct"
                name="Running total reach %"
                stroke={C.combined}
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Engagement & reach by day">
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH className="text-right">Daily uniques</TH>
              <TH className="text-right">Daily engagement %</TH>
              <TH className="text-right">Running total reach %</TH>
            </TR>
          </THead>
          <TBody>
            {days.map((d) => {
              const inBand =
                d.dailyEngagementPct >= ENGAGEMENT_TARGET.min &&
                d.dailyEngagementPct <= ENGAGEMENT_TARGET.max;
              return (
                <TR key={d.dateKey}>
                  <TD className="font-medium">{d.dateLabel}</TD>
                  <TD className="text-right">{fmtInt(d.combinedUniques)}</TD>
                  <TD className="text-right">
                    <span className={inBand ? "font-semibold text-success" : ""}>
                      {fmtPct(d.dailyEngagementPct)}
                    </span>
                  </TD>
                  <TD className="text-right">{fmtPct(d.runningReachPct)}</TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
