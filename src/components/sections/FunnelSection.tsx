"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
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

function shade(i: number, n: number): string {
  // Interpolate brand red -> navy for the funnel descent.
  const t = n <= 1 ? 0 : i / (n - 1);
  const from = [227, 0, 27];
  const to = [26, 43, 95];
  const c = from.map((f, k) => Math.round(f + (to[k] - f) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export function FunnelSection() {
  const { analytics, empty } = useAnalytics();
  const [campaign, setCampaign] = React.useState<"K3" | "K5">("K3");

  if (empty) return <EmptyState />;

  const funnel = analytics.funnels[campaign];
  const lastStep = funnel.steps[funnel.steps.length - 1];
  const retention = lastStep && funnel.cohortSize ? lastStep.customers / funnel.cohortSize : 0;

  return (
    <div className="space-y-5">
      <SectionCaption>
        Of the customers who purchased on the campaign&apos;s opening day, how many kept buying on
        every consecutive day since. The funnel can only ever shrink step to step.
      </SectionCaption>

      <ChartCard
        title="Day-1 cohort retention"
        description={`Anchored to ${funnel.anchorLabel} (Day-1)`}
        actions={
          <Segmented
            ariaLabel="Campaign"
            value={campaign}
            onChange={setCampaign}
            options={[
              { value: "K3", label: "K3 · Variant 4" },
              { value: "K5", label: "K5 · Variant 2" },
            ]}
          />
        }
        caption={funnel.note}
      >
        {funnel.partial && (
          <div className="mb-3 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{funnel.note}</span>
          </div>
        )}

        <div className="grid gap-4 pb-4 sm:grid-cols-3">
          <KpiCard label="Day-1 cohort" value={fmtInt(funnel.cohortSize)} accent="brand" />
          <KpiCard
            label={`Still active ${lastStep?.label ?? ""}`}
            value={fmtInt(lastStep?.customers ?? 0)}
            accent="navy"
          />
          <KpiCard label="End-to-end retention" value={fmtPct(retention)} accent="success" />
        </div>

        <div className="w-full" style={{ height: Math.max(200, funnel.steps.length * 38) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={funnel.steps}
              layout="vertical"
              margin={{ top: 4, right: 56, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={C.grid} horizontal={false} />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => fmtCompact(Number(v))} />
              <YAxis type="category" dataKey="label" {...axisProps} width={56} />
              <Tooltip
                cursor={{ fill: "var(--subtle)" }}
                content={
                  <ChartTooltip
                    formatter={(value, entry) => {
                      const p = entry.payload as { pctOfCohort?: number } | undefined;
                      return `${fmtInt(Number(value))} (${fmtPct(p?.pctOfCohort ?? 0)})`;
                    }}
                  />
                }
              />
              <Bar dataKey="customers" name="Customers" radius={[0, 6, 6, 0]} maxBarSize={28}>
                {funnel.steps.map((s, i) => (
                  <Cell key={s.day} fill={shade(i, funnel.steps.length)} />
                ))}
                <LabelList
                  dataKey="pctOfCohort"
                  position="right"
                  formatter={(v: number) => fmtPct(v)}
                  style={{ fill: "var(--muted-foreground)", fontSize: 11, fontWeight: 600 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Funnel table" description="Each step requires a purchase on every consecutive day from Day-1">
        <Table>
          <THead>
            <TR>
              <TH>Step</TH>
              <TH className="text-right">Customers</TH>
              <TH className="text-right">% of Day-1 cohort</TH>
              <TH className="text-right">Drop from previous</TH>
            </TR>
          </THead>
          <TBody>
            {funnel.steps.map((s, i) => {
              const prev = i > 0 ? funnel.steps[i - 1].customers : s.customers;
              const drop = prev - s.customers;
              return (
                <TR key={s.day}>
                  <TD className="font-medium">{s.label}</TD>
                  <TD className="text-right">{fmtInt(s.customers)}</TD>
                  <TD className="text-right font-semibold">{fmtPct(s.pctOfCohort)}</TD>
                  <TD className="text-right text-muted-foreground">
                    {i === 0 ? "—" : `−${fmtInt(drop)}`}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </ChartCard>
    </div>
  );
}
