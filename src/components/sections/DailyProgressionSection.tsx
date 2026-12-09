"use client";

import * as React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { fmtCompact, fmtInt, fmtPct, fmtSignedInt, fmtSignedPct } from "@/lib/analytics/format";
import { ChartCard, DetailPanel, EmptyState, SectionCaption, StatRow } from "@/components/common";
import { Segmented } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";
import type { DayRow } from "@/lib/analytics/types";

export function DailyProgressionSection() {
  const { analytics, empty } = useAnalytics();
  const [showCombined, setShowCombined] = React.useState<"on" | "off">("off");
  const [selected, setSelected] = React.useState<string | null>(null);

  if (empty) return <EmptyState />;

  const days = analytics.days;
  const selectedDay = days.find((d) => d.dateLabel === selected) ?? null;

  return (
    <div className="space-y-5">
      <SectionCaption>
        Unique purchasers per day for each campaign, in date order — the growth trend. An upward
        line is healthy; dips are flagged in red.
      </SectionCaption>

      <ChartCard
        title="Daily unique purchasers"
        description="Click a point or table row to drill into a day"
        actions={
          <Segmented
            ariaLabel="Combined line"
            value={showCombined}
            onChange={setShowCombined}
            options={[
              { value: "off", label: "K3 / K5" },
              { value: "on", label: "+ Combined" },
            ]}
          />
        }
        caption="Separate lines for K3 (Variant 4) and K5 (Variant 2). Combined = distinct MSISDNs active that day across both."
      >
        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={days}
              margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
              onClick={(state) => {
                const label = state?.activeLabel;
                if (typeof label === "string") setSelected((cur) => (cur === label ? null : label));
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="dateLabel" {...axisProps} minTickGap={16} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} width={46} />
              <Tooltip
                content={<ChartTooltip />}
                cursor={{ stroke: C.axis, strokeWidth: 1, strokeDasharray: "4 4" }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="k3Uniques"
                name="K3 uniques"
                stroke={C.k3}
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="k5Uniques"
                name="K5 uniques"
                stroke={C.k5}
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
              />
              {showCombined === "on" && (
                <Line
                  type="monotone"
                  dataKey="combinedUniques"
                  name="Combined"
                  stroke={C.combined}
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {selectedDay && (
        <DetailPanel title={`${selectedDay.dateLabel} — day detail`} onClose={() => setSelected(null)}>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <StatRow label="K3 unique purchasers" value={fmtInt(selectedDay.k3Uniques)} />
            <StatRow label="K5 unique purchasers" value={fmtInt(selectedDay.k5Uniques)} />
            <StatRow label="Combined (distinct)" value={fmtInt(selectedDay.combinedUniques)} />
            <StatRow
              label="Success rate"
              value={fmtPct(selectedDay.records ? selectedDay.success / selectedDay.records : 0)}
            />
            <StatRow label="Daily engagement %" value={fmtPct(selectedDay.dailyEngagementPct)} />
            <StatRow
              label="Day-over-day"
              value={
                selectedDay.dodChange == null
                  ? "—"
                  : `${fmtSignedInt(selectedDay.dodChange)} (${fmtSignedPct(selectedDay.dodPct)})`
              }
            />
          </div>
        </DetailPanel>
      )}

      <ChartCard title="Daily breakdown" description="K3 vs K5 uniques, growth and engagement by day">
        <Table>
          <THead>
            <TR>
              <TH>Date</TH>
              <TH className="text-right">K3 uniques</TH>
              <TH className="text-right">K5 uniques</TH>
              <TH className="text-right">Combined</TH>
              <TH className="text-right">DoD change</TH>
              <TH className="text-right">DoD %</TH>
              <TH className="text-right">Daily eng. %</TH>
            </TR>
          </THead>
          <TBody>
            {days.map((d: DayRow) => (
              <TR
                key={d.dateKey}
                data-selected={selected === d.dateLabel}
                onClick={() => setSelected((cur) => (cur === d.dateLabel ? null : d.dateLabel))}
                className="cursor-pointer"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setSelected((cur) => (cur === d.dateLabel ? null : d.dateLabel));
                }}
              >
                <TD className="font-medium">{d.dateLabel}</TD>
                <TD className="text-right">{fmtInt(d.k3Uniques)}</TD>
                <TD className="text-right">{fmtInt(d.k5Uniques)}</TD>
                <TD className="text-right font-semibold">{fmtInt(d.combinedUniques)}</TD>
                <TD className={`text-right ${d.dipped ? "text-danger" : d.dodChange ? "text-success" : ""}`}>
                  {d.dodChange == null ? "—" : fmtSignedInt(d.dodChange)}
                </TD>
                <TD className={`text-right ${d.dipped ? "text-danger" : d.dodChange ? "text-success" : ""}`}>
                  {d.dodPct == null ? "—" : fmtSignedPct(d.dodPct)}
                </TD>
                <TD className="text-right">{fmtPct(d.dailyEngagementPct)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
