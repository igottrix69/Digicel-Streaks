"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { fmtCompact, fmtInt, fmtPct } from "@/lib/analytics/format";
import { ChartCard, DetailPanel, EmptyState, KpiCard, SectionCaption } from "@/components/common";
import { Select } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CATEGORICAL, C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";

export function BonusSection() {
  const { analytics, empty } = useAnalytics();
  const [dayKey, setDayKey] = React.useState<string>("");

  if (empty) return <EmptyState />;

  const { bonus, days } = analytics;
  const topBonuses = bonus.byBonus.slice(0, 12);
  const dayBreakdown = dayKey && bonus.byDay[dayKey] ? bonus.byDay[dayKey] : null;
  const dayRows = dayBreakdown
    ? Object.entries(dayBreakdown).sort((a, b) => b[1] - a[1])
    : [];

  return (
    <div className="space-y-5">
      <SectionCaption>
        Which bonuses were actually delivered (SUCCESS only), by bonus type and by streak day — useful
        for spotting the most-granted rewards.
      </SectionCaption>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Bonuses delivered" value={fmtInt(bonus.totalSuccess)} accent="success" />
        <KpiCard label="Distinct bonus types" value={fmtInt(bonus.byBonus.length)} accent="navy" />
        <KpiCard
          label="Top bonus"
          value={bonus.byBonus[0] ? fmtInt(bonus.byBonus[0].count) : "—"}
          sub={bonus.byBonus[0]?.name}
          accent="brand"
        />
      </div>

      <ChartCard title="Bonuses delivered by type" description="Top 12 by volume">
        <div className="w-full" style={{ height: Math.max(220, topBonuses.length * 30) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topBonuses} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} />
              <YAxis type="category" dataKey="name" {...axisProps} width={150} tick={{ fontSize: 11, fill: C.axis }} />
              <Tooltip
                cursor={{ fill: "var(--subtle)" }}
                content={<ChartTooltip formatter={(v) => `${fmtInt(Number(v))} delivered`} />}
              />
              <Bar dataKey="count" name="Delivered" radius={[0, 5, 5, 0]} maxBarSize={24}>
                {topBonuses.map((b, i) => (
                  <Cell key={b.name} fill={CATEGORICAL[i % CATEGORICAL.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Bonuses by streak day" description="Delivery volume at each streak day">
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bonus.byStreakDay} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="name" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} width={46} />
              <Tooltip cursor={{ fill: "var(--subtle)" }} content={<ChartTooltip />} />
              <Bar dataKey="count" name="Delivered" fill={C.k5} radius={[5, 5, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Bonus breakdown table"
        description="All bonus types"
        actions={
          <Select value={dayKey} onChange={(e) => setDayKey(e.target.value)} aria-label="Drill into a day">
            <option value="">Drill into a day…</option>
            {days.map((d) => (
              <option key={d.dateKey} value={d.dateKey}>
                {d.dateLabel}
              </option>
            ))}
          </Select>
        }
      >
        {dayBreakdown && (
          <div className="mb-4">
            <DetailPanel
              title={`${days.find((d) => d.dateKey === dayKey)?.dateLabel} — bonuses delivered`}
              onClose={() => setDayKey("")}
            >
              <div className="grid gap-x-8 sm:grid-cols-2">
                {dayRows.map(([name, count]) => (
                  <div key={name} className="flex items-center justify-between gap-4 border-b border-border py-1.5 text-sm last:border-0">
                    <span className="min-w-0 truncate text-muted-foreground">{name}</span>
                    <span className="font-semibold tabular-nums">{fmtInt(count)}</span>
                  </div>
                ))}
              </div>
            </DetailPanel>
          </div>
        )}
        <Table>
          <THead>
            <TR>
              <TH>Bonus type (deliverableName)</TH>
              <TH className="text-right">Delivered</TH>
              <TH className="text-right">% of deliveries</TH>
            </TR>
          </THead>
          <TBody>
            {bonus.byBonus.map((b) => (
              <TR key={b.name}>
                <TD className="font-medium">{b.name}</TD>
                <TD className="text-right">{fmtInt(b.count)}</TD>
                <TD className="text-right">{fmtPct(b.pct)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
