"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { fmtCompact, fmtInt, fmtPct } from "@/lib/analytics/format";
import { ChartCard, EmptyState, KpiCard, SectionCaption } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";

export function BehaviourSection() {
  const { analytics, empty } = useAnalytics();
  if (empty) return <EmptyState />;

  const b = analytics.behaviour;
  const total = b.totalUnique || 1;
  const pct = (n: number) => n / total;

  // The three-way partition of all unique purchasers (sums to total).
  const composition = [
    {
      name: "All purchasers",
      "Single-day only": b.singleDayOnly,
      "No-gap (multi-day)": b.noGapMultiOnly,
      Gap: b.gap,
    },
  ];

  const rows = [
    { label: "Single-day only", value: b.singleDayOnly, def: "Bought on exactly one day (NOT the same as max streak = 1)." },
    { label: "Multi-day", value: b.multiDay, def: "Bought on two or more distinct days." },
    { label: "No-gap (incl. single-day)", value: b.noGapAll, def: "No skipped day between first and last purchase (single-day buyers included)." },
    { label: "No-gap (multi-day only)", value: b.noGapMultiOnly, def: "No skipped day AND bought on 2+ days." },
    { label: "Gap", value: b.gap, def: "Skipped ≥ 1 day between purchases." },
  ];

  return (
    <div className="space-y-5">
      <SectionCaption>
        How consistently customers bought. Single-day, no-gap and gap are counted by their exact
        definitions (shown below) — not by max streak length.
      </SectionCaption>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total unique purchasers" value={fmtInt(b.totalUnique)} accent="navy" />
        <KpiCard label="Single-day only" value={fmtInt(b.singleDayOnly)} sub={fmtPct(pct(b.singleDayOnly))} accent="warning" />
        <KpiCard label="No-gap (incl. single)" value={fmtInt(b.noGapAll)} sub={fmtPct(pct(b.noGapAll))} accent="success" />
        <KpiCard label="Gap" value={fmtInt(b.gap)} sub={fmtPct(pct(b.gap))} accent="danger" />
      </div>

      <ChartCard
        title="Purchaser composition"
        description="Single-day only + No-gap (multi-day) + Gap = all unique purchasers"
        caption="These three segments are mutually exclusive and sum to every unique purchaser."
      >
        <div className="h-[180px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={composition} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} />
              <YAxis type="category" dataKey="name" {...axisProps} width={90} />
              <Tooltip cursor={{ fill: "var(--subtle)" }} content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Single-day only" stackId="a" fill={C.warning} radius={[6, 0, 0, 6]} maxBarSize={60} />
              <Bar dataKey="No-gap (multi-day)" stackId="a" fill={C.success} maxBarSize={60} />
              <Bar dataKey="Gap" stackId="a" fill={C.danger} radius={[0, 6, 6, 0]} maxBarSize={60} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <ChartCard title="Behaviour breakdown">
          <Table>
            <THead>
              <TR>
                <TH>Category</TH>
                <TH className="text-right">Customers</TH>
                <TH className="text-right">% of unique</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.label}>
                  <TD className="font-medium">{r.label}</TD>
                  <TD className="text-right">{fmtInt(r.value)}</TD>
                  <TD className="text-right">{fmtPct(pct(r.value))}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </ChartCard>

        <Card>
          <CardContent className="space-y-2.5 p-4 text-sm">
            <h3 className="text-sm font-bold">What each label means</h3>
            {rows.map((r) => (
              <div key={r.label}>
                <p className="font-semibold">{r.label}</p>
                <p className="text-xs text-muted-foreground">{r.def}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
