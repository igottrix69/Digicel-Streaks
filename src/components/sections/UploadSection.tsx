"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  FileSpreadsheet,
  Info,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/misc";
import { ChartCard, StatRow } from "@/components/common";
import { useDataStore } from "@/lib/store/dataStore";
import { isAcceptedFile } from "@/lib/parse/parseFile";
import { fmtInt, fmtPct } from "@/lib/analytics/format";
import { cn } from "@/lib/utils";

function phaseLabel(phase?: string): string {
  if (phase === "seeding") return "Loading existing data…";
  if (phase === "processing") return "Parsing & merging rows…";
  if (phase === "saving") return "Saving to local database…";
  return "Processing…";
}

export function UploadSection() {
  const ingest = useDataStore((s) => s.ingest);
  const ingesting = useDataStore((s) => s.ingesting);
  const progress = useDataStore((s) => s.progress);
  const error = useDataStore((s) => s.error);
  const lastIngest = useDataStore((s) => s.lastIngest);
  const history = useDataStore((s) => s.ingestHistory);
  const storage = useDataStore((s) => s.storage);
  const totalRecords = useDataStore((s) => s.analytics.totals.records);

  const [dragActive, setDragActive] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = React.useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setLocalError(null);
      for (const file of Array.from(files)) {
        if (!isAcceptedFile(file.name)) {
          setLocalError(`"${file.name}" isn't a supported type. Use .xls, .xlsx, .csv or .txt.`);
          continue;
        }
        try {
          // eslint-disable-next-line no-await-in-loop
          await ingest(file);
        } catch {
          /* error surfaced via store */
        }
      }
    },
    [ingest],
  );

  const quotaWarning = storage && storage.pct > 0.8;

  return (
    <div className="space-y-5">
      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "relative flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
          dragActive ? "border-brand bg-brand-soft" : "border-border bg-card",
        )}
      >
        <div className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
          <CloudUpload className="size-8" />
        </div>
        <div>
          <h3 className="text-lg font-bold">Drop a streak-campaign file here</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            or click to browse — .xls, .xlsx, .csv, .txt (21 or 23 columns)
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={ingesting}
          className="mt-1 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-bold text-brand-fg shadow-sm transition-colors hover:bg-brand-dark disabled:opacity-60"
        >
          {ingesting ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
          {ingesting ? "Processing…" : "Choose file"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xls,.xlsx,.csv,.txt"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 text-success" />
          Parsed in your browser — raw data never leaves this device.
        </p>
      </div>

      {/* Progress */}
      {ingesting && (
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{phaseLabel(progress?.phase)}</span>
              <span className="tabular-nums text-muted-foreground">
                {progress ? `${fmtInt(progress.rowsParsed)} rows` : ""}
              </span>
            </div>
            <Progress value={(progress?.pct ?? 0) * 100} />
          </CardContent>
        </Card>
      )}

      {/* Errors */}
      {(error || localError) && !ingesting && (
        <Card className="border-danger">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" />
            <div>
              <p className="font-semibold text-danger">Upload problem</p>
              <p className="text-muted-foreground">{localError || error}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Last ingest summary */}
      {lastIngest && !ingesting && (
        <ChartCard
          title="Last upload"
          description={lastIngest.fileName}
          actions={
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="size-3.5" />
              Merged
            </Badge>
          }
        >
          <div className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
            <StatRow label="Rows parsed" value={fmtInt(lastIngest.rowsParsed)} />
            <StatRow label="New rows added" value={fmtInt(lastIngest.added)} />
            <StatRow label="Duplicates skipped" value={fmtInt(lastIngest.duplicates)} />
            <StatRow label="Rows dropped" value={fmtInt(lastIngest.dropped)} />
            <StatRow
              label="Date range detected"
              value={
                lastIngest.dateRange
                  ? `${lastIngest.dateRange.startLabel} – ${lastIngest.dateRange.endLabel}`
                  : "—"
              }
            />
            <StatRow
              label="Campaigns detected"
              value={lastIngest.campaignsDetected.join(", ") || "—"}
            />
            <StatRow label="Master total now" value={fmtInt(lastIngest.totalRecordsAfter)} />
            <StatRow label="Unique purchasers now" value={fmtInt(lastIngest.uniquePurchasersAfter)} />
          </div>

          {Object.keys(lastIngest.dropReasons).length > 0 && (
            <div className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
              <span className="font-semibold">Dropped rows: </span>
              {Object.entries(lastIngest.dropReasons)
                .map(([reason, n]) => `${fmtInt(n)} × ${reason}`)
                .join("  ·  ")}
            </div>
          )}
        </ChartCard>
      )}

      {/* Storage + how it works */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Info className="size-4 text-navy" /> How merging works
            </h3>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li>• Each upload <strong>appends</strong> to the master dataset — it never replaces it.</li>
              <li>• Re-uploading the same file is safe: rows are de-duplicated by a robust key.</li>
              <li>• Everything stays sorted chronologically, so Nov → Dec reads as one series.</li>
              <li>• All sections recompute automatically after every merge.</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-4">
            <h3 className="text-sm font-bold">Local storage</h3>
            {storage ? (
              <>
                <Progress value={storage.pct * 100} />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {(storage.usage / 1_048_576).toFixed(1)} MB of{" "}
                    {(storage.quota / 1_048_576).toFixed(0)} MB used ({fmtPct(storage.pct)})
                  </span>
                  <span>{fmtInt(totalRecords)} rows stored</span>
                </div>
                {quotaWarning && (
                  <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                    Storage is getting full. Consider exporting then clearing older data from the
                    Raw Data section before importing more.
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Storage estimate unavailable in this browser.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent uploads */}
      {history.length > 1 && (
        <ChartCard title="Recent uploads" description={`${history.length} tracked`}>
          <div className="space-y-1.5">
            {history
              .slice()
              .reverse()
              .slice(0, 8)
              .map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{h.fileName}</span>
                  <span className="text-xs text-muted-foreground">
                    +{fmtInt(h.added)} new · {fmtInt(h.duplicates)} dup
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    {h.dateRange ? `${h.dateRange.startLabel}–${h.dateRange.endLabel}` : ""}
                  </span>
                </div>
              ))}
          </div>
        </ChartCard>
      )}
    </div>
  );
}
