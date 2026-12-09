"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ShieldCheck } from "lucide-react";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { fmtCompact, fmtInt, fmtPct } from "@/lib/analytics/format";
import { ChartCard, EmptyState, KpiCard, SectionCaption } from "@/components/common";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CATEGORICAL, C, ChartTooltip, axisProps } from "@/components/charts/ChartKit";

export function ErrorsSection() {
  const { analytics, empty } = useAnalytics();
  if (empty) return <EmptyState />;

  const { errors, totals } = analytics;
  const topErrors = errors.byError.slice(0, 12);
  const failRate = totals.records ? totals.failed / totals.records : 0;

  if (errors.totalFailed === 0) {
    return (
      <div className="space-y-5">
        <SectionCaption>
          Failed deliveries by reason, day and campaign. FAILED records live here and are never counted
          as purchases anywhere else.
        </SectionCaption>
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
              <ShieldCheck className="size-7" />
            </div>
            <div>
              <h3 className="text-base font-bold">No failures recorded</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Every record in the dataset is a successful delivery.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SectionCaption>
        Failed deliveries by reason, day and campaign. FAILED records live here and are never counted
        as purchases anywhere else in the dashboard.
      </SectionCaption>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Total failures" value={fmtInt(errors.totalFailed)} accent="danger" />
        <KpiCard label="Overall failure rate" value={fmtPct(failRate)} sub="failed ÷ all records" accent="warning" />
        <KpiCard
          label="Top failure reason"
          value={errors.byError[0] ? fmtInt(errors.byError[0].count) : "—"}
          sub={errors.byError[0]?.name}
          accent="navy"
        />
      </div>

      <ChartCard title="Failures by reason" description="Top 12 returnCodeDescription values">
        <div className="w-full" style={{ height: Math.max(220, topErrors.length * 30) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topErrors} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} />
              <YAxis type="category" dataKey="name" {...axisProps} width={160} tick={{ fontSize: 11, fill: C.axis }} />
              <Tooltip
                cursor={{ fill: "var(--subtle)" }}
                content={<ChartTooltip formatter={(v) => `${fmtInt(Number(v))} failures`} />}
              />
              <Bar dataKey="count" name="Failures" radius={[0, 5, 5, 0]} maxBarSize={24}>
                {topErrors.map((e, i) => (
                  <Cell key={e.name} fill={CATEGORICAL[i % CATEGORICAL.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Failures by day & campaign" description="Stacked by campaign">
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={errors.byDay} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
              <XAxis dataKey="dateLabel" {...axisProps} minTickGap={16} />
              <YAxis {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} width={46} />
              <Tooltip cursor={{ fill: "var(--subtle)" }} content={<ChartTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="k3" name="K3" stackId="f" fill={C.k3} maxBarSize={30} />
              <Bar dataKey="k5" name="K5" stackId="f" fill={C.k5} maxBarSize={30} />
              <Bar dataKey="other" name="Other" stackId="f" fill={C.axis} radius={[4, 4, 0, 0]} maxBarSize={30} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Failure reasons table">
        <Table>
          <THead>
            <TR>
              <TH>Error reason (returnCodeDescription)</TH>
              <TH className="text-right">Failures</TH>
              <TH className="text-right">% of failures</TH>
            </TR>
          </THead>
          <TBody>
            {errors.byError.map((e) => (
              <TR key={e.name}>
                <TD className="font-medium">{e.name}</TD>
                <TD className="text-right">{fmtInt(e.count)}</TD>
                <TD className="text-right">{fmtPct(e.pct)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
