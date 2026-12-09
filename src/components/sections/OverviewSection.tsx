"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useAnalytics } from "@/lib/hooks/useAnalytics";
import { useDataStore } from "@/lib/store/dataStore";
import { useUiStore } from "@/lib/store/uiStore";
import type { SectionId } from "@/lib/sections";
import { fmtInt, fmtPct } from "@/lib/analytics/format";
import { EmptyState, KpiCard, SectionCaption } from "@/components/common";
import { Card } from "@/components/ui/card";
import { C, ChartTooltip } from "@/components/charts/ChartKit";

function MiniCard({
  title,
  target,
  children,
}: {
  title: string;
  target: SectionId;
  children: React.ReactNode;
}) {
  const setActive = useUiStore((s) => s.setActive);
  return (
    <Card className="flex flex-col overflow-hidden">
      <button
        onClick={() => setActive(target)}
        className="flex items-center justify-between border-b border-border px-4 py-2.5 text-left transition-colors hover:bg-subtle"
      >
        <span className="text-sm font-bold">{title}</span>
        <span className="flex items-center gap-1 text-xs font-semibold text-brand">
          View <ArrowRight className="size-3.5" />
        </span>
      </button>
      <div className="flex-1 p-3">{children}</div>
    </Card>
  );
}

export function OverviewSection() {
  const { analytics, empty } = useAnalytics();
  const lastIngest = useDataStore((s) => s.lastIngest);

  if (empty) {
    return (
      <EmptyState
        title="Welcome to Digicel Streaks"
        message="No data yet. Upload a streak-campaign export (.xls, .xlsx, .csv or .txt) and every section below will populate automatically."
      />
    );
  }

  const { totals, days, distribution } = analytics;
  const k3u = totals.k3.uniquePurchasers;
  const k5u = totals.k5.uniquePurchasers;
  const splitSum = Math.max(1, k3u + k5u);

  return (
    <div className="space-y-5">
      <SectionCaption>
        The whole campaign rolled up. Only SUCCESS (Delivered) records count as purchases; failures are
        isolated in Errors &amp; Failures.
      </SectionCaption>

      {lastIngest && (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-navy-soft px-4 py-3 text-sm">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-navy" />
          <p className="text-foreground">
            <span className="font-semibold">Since last upload</span> ({lastIngest.fileName}):
            added <span className="font-semibold">{fmtInt(lastIngest.added)}</span> new rows
            {lastIngest.duplicates > 0 && <> · {fmtInt(lastIngest.duplicates)} duplicates skipped</>} ·
            master now holds <span className="font-semibold">{fmtInt(lastIngest.totalRecordsAfter)}</span> records
            {lastIngest.dateRange && (
              <> covering {lastIngest.dateRange.startLabel} – {lastIngest.dateRange.endLabel}</>
            )}.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total records" value={fmtInt(totals.records)} accent="navy" />
        <KpiCard label="SUCCESS (purchases)" value={fmtInt(totals.success)} accent="success" />
        <KpiCard label="FAILED" value={fmtInt(totals.failed)} accent="danger" />
        <KpiCard label="Success rate" value={fmtPct(totals.successRate)} accent="brand" />
        <KpiCard
          label="Unique purchasers"
          value={fmtInt(totals.uniquePurchasers)}
          sub="distinct MSISDNs (true count)"
          accent="navy"
        />
        <KpiCard
          label="Total reach %"
          value={fmtPct(totals.reachPct)}
          sub={`of ${fmtInt(analytics.base)} base`}
          accent="brand"
        />
        <KpiCard
          label="Combined K3+K5 reach"
          value={fmtInt(totals.combinedK3K5Reach)}
          sub={`${fmtInt(totals.overlap)} overlap · deduped`}
          accent="success"
        />
        <KpiCard
          label="Date range"
          value={totals.dateRange ? `${totals.dateRange.days}d` : "—"}
          sub={
            totals.dateRange
              ? `${totals.dateRange.startLabel} – ${totals.dateRange.endLabel}`
              : undefined
          }
          accent="navy"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <MiniCard title="Daily progression" target="daily">
          <div className="h-[140px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={days} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
                <defs>
                  <linearGradient id="ovGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C.brand} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={C.brand} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="combinedUniques"
                  name="Combined uniques"
                  stroke={C.brand}
                  strokeWidth={2}
                  fill="url(#ovGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-center text-xs text-muted-foreground">Combined unique purchasers / day</p>
        </MiniCard>

        <MiniCard title="Streak decay" target="streak-distribution">
          <div className="h-[140px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distribution.combined.buckets} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
                <Tooltip cursor={{ fill: "var(--subtle)" }} content={<ChartTooltip />} />
                <Bar dataKey="customers" name="Customers" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {distribution.combined.buckets.map((b) => (
                    <Cell key={b.bucket} fill={C.k3} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-center text-xs text-muted-foreground">Customers by max streak length</p>
        </MiniCard>

        <MiniCard title="K3 vs K5 split" target="campaign">
          <div className="flex h-[140px] flex-col justify-center gap-4">
            <div className="flex h-6 w-full overflow-hidden rounded-full border border-border">
              <div
                className="flex items-center justify-center text-[10px] font-bold text-white"
                style={{ width: `${(k3u / splitSum) * 100}%`, background: C.k3 }}
                title={`K3: ${fmtInt(k3u)}`}
              >
                {k3u / splitSum > 0.12 ? fmtPct(k3u / splitSum, 0) : ""}
              </div>
              <div
                className="flex items-center justify-center text-[10px] font-bold text-white"
                style={{ width: `${(k5u / splitSum) * 100}%`, background: C.k5 }}
                title={`K5: ${fmtInt(k5u)}`}
              >
                {k5u / splitSum > 0.12 ? fmtPct(k5u / splitSum, 0) : ""}
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: C.k3 }} />
                K3 <strong>{fmtInt(k3u)}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: C.k5 }} />
                K5 <strong>{fmtInt(k5u)}</strong>
              </span>
            </div>
          </div>
          <p className="mt-1 text-center text-xs text-muted-foreground">Unique purchasers by campaign</p>
        </MiniCard>
      </div>
    </div>
  );
}
