"use client";

/*
 * Raw master table, backed by IndexedDB rather than an in-memory array — the
 * dataset can be ~750k rows, far too many to keep resident. On a filter change we
 * scan IndexedDB once for the matching primary keys (chronological order), cache
 * that list, then fetch only the visible page's full records. Paging is then
 * instant; only filter/search changes trigger a rescan (debounced).
 */

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Loader2,
  Search,
  Trash2,
} from "lucide-react";
import type { StreakRecord } from "@/lib/analytics/types";
import { useDataStore } from "@/lib/store/dataStore";
import {
  getRecordsByKeys,
  getRecordsPageByTime,
  queryKeys,
  type RawFilter,
} from "@/lib/db/idb";
import { exportAllRecords } from "@/lib/export";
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

const COLUMNS: ColumnDef[] = [
  { key: "Date", label: "Date", width: 90, get: (r) => r.dateLabel },
  { key: "Campaign", label: "Campaign", width: 90, get: (r) => r.campaign },
  { key: "Status", label: "Status", width: 96, get: (r) => r.status },
  { key: "StreakDay", label: "Streak Day", width: 110, get: (r) => r.streakDay },
  { key: "msisdn", label: "msisdn", width: 130, get: (r) => r.msisdn },
  { key: "customerID", label: "customerID", width: 150, get: (r) => r.customerID },
  { key: "featureName", label: "featureName", width: 110, get: (r) => r.featureName },
  { key: "deliverableName", label: "deliverableName", width: 190, get: (r) => r.deliverableName },
  { key: "returnCode", label: "returnCode", width: 110, get: (r) => r.returnCode },
  {
    key: "returnCodeDescription",
    label: "returnCodeDescription",
    width: 190,
    get: (r) => r.errorType,
  },
  { key: "origin", label: "origin", width: 200, get: (r) => r.origin },
  { key: "eventDatetime", label: "eventDatetime", width: 180, get: (r) => r.eventDatetime },
  { key: "eventID", label: "eventID", width: 150, get: (r) => r.eventID },
  { key: "deliveryRequestID", label: "deliveryRequestID", width: 160, get: (r) => r.deliveryRequestID },
];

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
  const recordCount = useDataStore((s) => s.recordCount);
  const dataVersion = useDataStore((s) => s.dataVersion);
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

  // matchedKeys holds the filtered result's keys (chronological). null means
  // "no filter active" — then we page straight off the index with no full scan.
  const [matchedKeys, setMatchedKeys] = React.useState<string[] | null>(null);
  const [scanning, setScanning] = React.useState(false);
  const [pageRows, setPageRows] = React.useState<StreakRecord[]>([]);
  const [loadingPage, setLoadingPage] = React.useState(false);

  const isFiltered =
    campaign !== "all" || status !== "all" || dateKey !== "all" || debounced !== "";

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim().toLowerCase()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Scan IndexedDB for matching keys only when a filter is active; otherwise the
  // whole dataset is the result and we page it directly (instant).
  const scanToken = React.useRef(0);
  React.useEffect(() => {
    setPage(0);
    if (recordCount === 0 || !isFiltered) {
      ++scanToken.current;
      setMatchedKeys(null);
      setScanning(false);
      return;
    }
    const token = ++scanToken.current;
    const filter: RawFilter = { campaign, status, dateKey, search: debounced };
    setScanning(true);
    queryKeys(filter)
      .then((keys) => {
        if (scanToken.current === token) setMatchedKeys(keys);
      })
      .catch(() => {
        if (scanToken.current === token) setMatchedKeys([]);
      })
      .finally(() => {
        if (scanToken.current === token) setScanning(false);
      });
  }, [campaign, status, dateKey, debounced, dataVersion, recordCount, isFiltered]);

  const totalMatches = isFiltered ? matchedKeys?.length ?? 0 : recordCount;
  const totalPages = Math.max(1, Math.ceil(totalMatches / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * pageSize;

  // Fetch the current page's full records (by key when filtered, else by index).
  const pageToken = React.useRef(0);
  React.useEffect(() => {
    if (recordCount === 0) {
      setPageRows([]);
      return;
    }
    if (isFiltered && matchedKeys === null) return; // waiting for the scan
    const token = ++pageToken.current;
    setLoadingPage(true);
    const fetch = isFiltered
      ? getRecordsByKeys((matchedKeys ?? []).slice(start, start + pageSize))
      : getRecordsPageByTime(start, pageSize);
    fetch
      .then((rows) => {
        if (pageToken.current === token) setPageRows(rows);
      })
      .catch(() => {
        if (pageToken.current === token) setPageRows([]);
      })
      .finally(() => {
        if (pageToken.current === token) setLoadingPage(false);
      });
  }, [isFiltered, matchedKeys, start, pageSize, recordCount, dataVersion]);

  React.useEffect(() => {
    setPage(0);
  }, [pageSize]);

  const visibleCols = COLUMNS.filter((c) => visible.has(c.key));

  if (recordCount === 0) {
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
      await exportAllRecords(fmt);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="navy">{fmtInt(recordCount)} total rows</Badge>
          {dateRange && (
            <Badge variant="default">
              {dateRange.startLabel} – {dateRange.endLabel}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExport("csv")} disabled={exporting}>
            {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExport("xlsx")} disabled={exporting}>
            {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} XLSX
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
        description={
          scanning
            ? "Filtering…"
            : `${fmtInt(totalMatches)} rows match the current filters`
        }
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
              {COLUMNS.map((c) => (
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
        <div className="relative rounded-lg border border-border">
          {loadingPage && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}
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
              {pageRows.length === 0 && !loadingPage && (
                <TR>
                  <TD colSpan={visibleCols.length} className="py-6 text-center text-muted-foreground">
                    {scanning ? "Filtering…" : "No rows match the current filters."}
                  </TD>
                </TR>
              )}
            </TBody>
          </Table>
        </div>

        {/* Pagination */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>
              {totalMatches === 0
                ? "No rows"
                : `${fmtInt(start + 1)}–${fmtInt(Math.min(start + pageSize, totalMatches))} of ${fmtInt(totalMatches)}`}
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
          Export writes the full merged dataset ({fmtInt(recordCount)} rows), not just the filtered
          view. CSV is recommended for very large datasets.
        </p>
      </ChartCard>
    </div>
  );
}
