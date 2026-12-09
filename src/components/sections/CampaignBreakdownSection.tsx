"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { fmtCompact, fmtInt, fmtPct } from "@/lib/analytics/format";
import { ChartCard, EmptyState, SectionCaption, StatRow } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";
import type { CampaignTotals } from "@/lib/analytics/types";

function CampaignCard({ t, color }: { t: CampaignTotals; color: string }) {
  const title = t.campaign === "K3" ? "K3 — Variant 4" : "K5 — Variant 2";
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-border p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <span className="size-3 rounded-sm" style={{ background: color }} />
          {title}
        </h3>
        <Badge variant={t.campaign === "K3" ? "brand" : "navy"}>{fmtInt(t.uniquePurchasers)} unique</Badge>
      </div>
      <CardContent className="p-4">
        <StatRow label="Records" value={fmtInt(t.records)} />
        <StatRow label="SUCCESS" value={fmtInt(t.success)} />
        <StatRow label="FAILED" value={fmtInt(t.failed)} />
        <StatRow label="Success rate" value={fmtPct(t.successRate)} />
        <StatRow label="Unique purchasers" value={fmtInt(t.uniquePurchasers)} />
        <StatRow label="Reach %" value={fmtPct(t.reachPct)} />
      </CardContent>
    </Card>
  );
}

export function CampaignBreakdownSection() {
  const { analytics, empty } = useAnalytics();
  const [dayKey, setDayKey] = React.useState<string>("");

  if (empty) return <EmptyState />;

  const { totals, days } = analytics;
  const selectedDay = days.find((d) => d.dateKey === dayKey) ?? null;

  const donutData = selectedDay
    ? [
        { name: "K3", value: selectedDay.k3Uniques },
        { name: "K5", value: selectedDay.k5Uniques },
      ]
    : [];

  return (
    <div className="space-y-5">
      <SectionCaption>
        K3 (Variant 4) and K5 (Variant 2) side by side. A customer can only ever be in one campaign;
        combined reach is deduped by MSISDN.
      </SectionCaption>

      <div className="grid gap-4 md:grid-cols-2">
        <CampaignCard t={totals.k3} color={C.k3} />
        <CampaignCard t={totals.k5} color={C.k5} />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <span className="text-muted-foreground">Combined K3 + K5 deduped reach: </span>
            <span className="font-bold">{fmtInt(totals.combinedK3K5Reach)}</span>
            <span className="text-muted-foreground"> ({fmtPct(totals.combinedK3K5ReachPct)})</span>
          </div>
          <Badge variant="warning">
            {fmtInt(totals.overlap)} MSISDNs overlap — dedup applied
          </Badge>
        </CardContent>
      </Card>

      <ChartCard
        title="Daily unique purchasers — K3 vs K5"
        description="Grouped by day"
        caption="Bars show distinct purchasers each day per campaign."
      >
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="dateLabel" {...axisProps} minTickGap={16} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} width={46} />
              <Tooltip cursor={{ fill: "var(--subtle)" }} content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="k3Uniques" name="K3" fill={C.k3} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="k5Uniques" name="K5" fill={C.k5} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Single-day split"
        description="Pick a day to see its K3-vs-K5 breakdown"
        actions={
          <Select value={dayKey} onChange={(e) => setDayKey(e.target.value)} aria-label="Select day">
            <option value="">Select a day…</option>
            {days.map((d) => (
              <option key={d.dateKey} value={d.dateKey}>
                {d.dateLabel}
              </option>
            ))}
          </Select>
        }
      >
        {selectedDay ? (
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    <Cell fill={C.k3} />
                    <Cell fill={C.k5} />
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div>
              <StatRow label="K3 unique purchasers" value={fmtInt(selectedDay.k3Uniques)} />
              <StatRow label="K5 unique purchasers" value={fmtInt(selectedDay.k5Uniques)} />
              <StatRow label="Combined (distinct)" value={fmtInt(selectedDay.combinedUniques)} />
              <StatRow
                label="Success rate"
                value={fmtPct(selectedDay.records ? selectedDay.success / selectedDay.records : 0)}
              />
            </div>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Choose a day above to see the K3-vs-K5 split.
          </p>
        )}
      </ChartCard>

      <ChartCard title="Comparison table">
        <Table>
          <THead>
            <TR>
              <TH>Metric</TH>
              <TH className="text-right">K3 (Variant 4)</TH>
              <TH className="text-right">K5 (Variant 2)</TH>
            </TR>
          </THead>
          <TBody>
            <TR>
              <TD className="font-medium">Records</TD>
              <TD className="text-right">{fmtInt(totals.k3.records)}</TD>
              <TD className="text-right">{fmtInt(totals.k5.records)}</TD>
            </TR>
            <TR>
              <TD className="font-medium">SUCCESS</TD>
              <TD className="text-right">{fmtInt(totals.k3.success)}</TD>
              <TD className="text-right">{fmtInt(totals.k5.success)}</TD>
            </TR>
            <TR>
              <TD className="font-medium">FAILED</TD>
              <TD className="text-right">{fmtInt(totals.k3.failed)}</TD>
              <TD className="text-right">{fmtInt(totals.k5.failed)}</TD>
            </TR>
            <TR>
              <TD className="font-medium">Success rate</TD>
              <TD className="text-right">{fmtPct(totals.k3.successRate)}</TD>
              <TD className="text-right">{fmtPct(totals.k5.successRate)}</TD>
            </TR>
            <TR>
              <TD className="font-medium">Unique purchasers</TD>
              <TD className="text-right">{fmtInt(totals.k3.uniquePurchasers)}</TD>
              <TD className="text-right">{fmtInt(totals.k5.uniquePurchasers)}</TD>
            </TR>
            <TR>
              <TD className="font-medium">Reach %</TD>
              <TD className="text-right">{fmtPct(totals.k3.reachPct)}</TD>
              <TD className="text-right">{fmtPct(totals.k5.reachPct)}</TD>
            </TR>
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
