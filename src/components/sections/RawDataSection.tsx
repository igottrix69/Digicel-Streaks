"use client";

/*
 * Raw master table. For smooth behaviour at very large row counts we render only
 * one page of rows at a time (pagination) rather than mounting every <tr>. This
 * keeps the DOM tiny regardless of dataset size; filtering is a single O(n) pass
 * over the in-memory array (search is debounced).
 */

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
  Trash2,
} from "lucide-react";
import { RAW_COLUMNS } from "@/lib/analytics/constants";
import type { StreakRecord } from "@/lib/analytics/types";
import { useDataStore } from "@/lib/store/dataStore";
import { exportRecords } from "@/lib/export";
import { fmtInt } from "@/lib/analytics/format";
import { ChartCard, EmptyState } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

interface ColumnDef {
  key: string;
  label: string;
  width: number;
  get: (r: StreakRecord) => string;
}

const DERIVED_COLUMNS: ColumnDef[] = [
  { key: "Date", label: "Date", width: 90, get: (r) => r.dateLabel },
  { key: "Campaign", label: "Campaign", width: 90, get: (r) => r.campaign },
  { key: "Status", label: "Status", width: 96, get: (r) => r.status },
  { key: "StreakDay", label: "Streak Day", width: 96, get: (r) => r.streakDay },
];

const RAW_COLUMN_DEFS: ColumnDef[] = RAW_COLUMNS.map((c) => ({
  key: c,
  label: c,
  width: c === "msisdn" ? 130 : c === "eventDatetime" ? 170 : 150,
  get: (r: StreakRecord) => r.raw[c] ?? "",
}));

const ALL_COLUMNS: ColumnDef[] = [...DERIVED_COLUMNS, ...RAW_COLUMN_DEFS];

const DEFAULT_VISIBLE = new Set([
  "Date",
  "Campaign",
  "Status",
  "StreakDay",
  "msisdn",
  "featureName",
  "deliverableName",
  "returnCodeDescription",
  "eventDatetime",
]);

const PAGE_SIZES = [50, 100, 200, 500];

export function RawDataSection() {
  const records = useDataStore((s) => s.records);
  const clearAll = useDataStore((s) => s.clearAll);
  const dateRange = useDataStore((s) => s.analytics.totals.dateRange);
  const days = useDataStore((s) => s.analytics.days);

  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [campaign, setCampaign] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [dateKey, setDateKey] = React.useState("all");
  const [visible, setVisible] = React.useState<Set<string>>(new Set(DEFAULT_VISIBLE));
  const [page, setPage] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(100);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim().toLowerCase()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const filtered = React.useMemo(() => {
    const q = debounced;
    return records.filter((r) => {
      if (campaign !== "all" && r.campaign !== campaign) return false;
      if (status !== "all" && r.status !== status) return false;
      if (dateKey !== "all" && r.dateKey !== dateKey) return false;
      if (q) {
        const hay = `${r.msisdn} ${r.featureName} ${r.deliverableName} ${r.errorType} ${r.raw.eventID ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, campaign, status, dateKey, debounced]);

  React.useEffect(() => {
    setPage(0);
  }, [campaign, status, dateKey, debounced, pageSize]);

  const visibleCols = ALL_COLUMNS.filter((c) => visible.has(c.key));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  if (records.length === 0) {
    return (
      <EmptyState
        title="No records stored"
        message="Upload a streak-campaign file to build the master dataset, then browse, filter and export it here."
      />
    );
  }

  const toggleCol = (key: string) =>
    setVisible((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const handleExport = async (fmt: "csv" | "xlsx") => {
    setExporting(true);
    try {
      await exportRecords(records, fmt);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="navy">{fmtInt(records.length)} total rows</Badge>
          {dateRange && (
            <Badge variant="default">
              {dateRange.startLabel} – {dateRange.endLabel}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport("csv")} disabled={exporting}>
            <Download className="size-4" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("xlsx")} disabled={exporting}>
            <Download className="size-4" /> XLSX
          </Button>
          {confirmClear ? (
            <div className="flex items-center gap-1.5">
              <Button variant="danger" size="sm" onClick={() => { void clearAll(); setConfirmClear(false); }}>
                Confirm clear
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setConfirmClear(true)}>
              <Trash2 className="size-4" /> Clear all
            </Button>
          )}
        </div>
      </div>

      <ChartCard
        title="Merged master table"
        description={`${fmtInt(filtered.length)} rows match the current filters`}
      >
        {/* Toolbar */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search msisdn, bonus, error, eventID…"
              className="pl-8"
            />
          </div>
          <Select value={campaign} onChange={(e) => setCampaign(e.target.value)} aria-label="Filter campaign">
            <option value="all">All campaigns</option>
            <option value="K3">K3</option>
            <option value="K5">K5</option>
            <option value="Other">Other</option>
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
            <option value="all">All statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILED">FAILED</option>
          </Select>
          <Select value={dateKey} onChange={(e) => setDateKey(e.target.value)} aria-label="Filter date">
            <option value="all">All dates</option>
            {days.map((d) => (
              <option key={d.dateKey} value={d.dateKey}>
                {d.dateLabel}
              </option>
            ))}
          </Select>
          <details className="relative">
            <summary className="flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm shadow-sm hover:bg-subtle">
              <Columns3 className="size-4" /> Columns
            </summary>
            <div className="absolute right-0 z-20 mt-1 max-h-72 w-56 overflow-y-auto rounded-lg border border-border bg-popover p-2 shadow-card-hover">
              {ALL_COLUMNS.map((c) => (
                <label
                  key={c.key}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-subtle"
                >
                  <input
                    type="checkbox"
                    checked={visible.has(c.key)}
                    onChange={() => toggleCol(c.key)}
                    className="accent-brand"
                  />
                  <span className="truncate">{c.label}</span>
                </label>
              ))}
            </div>
          </details>
        </div>

        {/* Table */}
        <div className="rounded-lg border border-border">
          <Table>
            <THead>
              <TR>
                {visibleCols.map((c) => (
                  <TH key={c.key} style={{ minWidth: c.width }}>
                    {c.label}
                  </TH>
                ))}
              </TR>
            </THead>
            <TBody>
              {pageRows.map((r, i) => (
                <TR key={`${r.key}-${i}`}>
                  {visibleCols.map((c) => {
                    const val = c.get(r);
                    if (c.key === "Status") {
                      return (
                        <TD key={c.key} style={{ minWidth: c.width }}>
                          <Badge variant={r.status === "SUCCESS" ? "success" : "danger"}>{val}</Badge>
                        </TD>
                      );
                    }
                    if (c.key === "Campaign") {
                      return (
                        <TD key={c.key} style={{ minWidth: c.width }}>
                          <Badge variant={r.campaign === "K3" ? "brand" : r.campaign === "K5" ? "navy" : "default"}>
                            {val}
                          </Badge>
                        </TD>
                      );
                    }
                    return (
                      <TD key={c.key} style={{ minWidth: c.width }} className="max-w-[260px] truncate" title={val}>
                        {val}
                      </TD>
                    );
                  })}
                </TR>
              ))}
            </TBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>
              {filtered.length === 0
                ? "No rows"
                : `${fmtInt(start + 1)}–${fmtInt(Math.min(start + pageSize, filtered.length))} of ${fmtInt(filtered.length)}`}
            </span>
            <Select
              value={String(pageSize)}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-8"
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} / page
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
            >
              <ChevronLeft className="size-4" /> Prev
            </Button>
            <span className="tabular-nums text-muted-foreground">
              Page {safePage + 1} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={safePage >= totalPages - 1}
            >
              Next <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Export writes the full merged dataset ({fmtInt(records.length)} rows), not just the filtered
          view.
        </p>
      </ChartCard>
    </div>
  );
}
