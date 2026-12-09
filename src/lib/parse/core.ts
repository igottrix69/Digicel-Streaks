import {
  canonicalHeader,
  deriveRow,
  validateColumns,
} from "@/lib/analytics/derive";
import { ELIGIBLE_BASE, REQUIRED_COLUMNS } from "@/lib/analytics/constants";
import { AnalyticsAccumulator } from "@/lib/analytics/metrics";
import type { Analytics, StreakRecord } from "@/lib/analytics/types";
import {
  getIngestHistory,
  putRecords,
  pushIngestSummary,
  setStoredAnalytics,
  streamStoredRecords,
  type IngestSummary,
} from "@/lib/db/idb";
import { streamXlsx } from "./xlsx-stream";

export interface IngestProgress {
  phase: "seeding" | "processing" | "saving";
  pct: number; // 0..1 (−1 when indeterminate)
  rowsParsed: number;
}

export interface IngestResult {
  summary: IngestSummary;
  analytics: Analytics;
}

interface RowHandlers {
  onHeader: (headers: string[]) => void;
  onRow: (row: Record<string, string>) => void;
  onFlush?: () => void | Promise<void>;
  onProgress?: (pct: number, rows: number) => void;
}

const WRITE_CHUNK = 5000;

/**
 * Parse a file and merge it into the IndexedDB master, computing fresh analytics
 * over the whole (existing + new) dataset — all with bounded memory. Runs in the
 * worker when available, otherwise on the main thread; both import this.
 *
 * Flow: seed the analytics engine + de-dup key set from what's already stored,
 * then stream the new file, dropping unparseable rows and duplicates, writing
 * survivors to IndexedDB in chunks, and feeding them into the engine. Finally
 * persist the analytics + an ingest summary and return both.
 */
export async function ingestFileToDB(
  file: File,
  onProgress?: (p: IngestProgress) => void,
): Promise<IngestResult> {
  const acc = new AnalyticsAccumulator({ base: ELIGIBLE_BASE });
  const keys = new Set<string>();

  // 1) Seed from the existing master so analytics covers every upload.
  onProgress?.({ phase: "seeding", pct: -1, rowsParsed: 0 });
  await streamStoredRecords((r) => {
    keys.add(r.key);
    acc.add(r);
  });

  // 2) Stream the new file.
  let headerValidated = false;
  let parsed = 0;
  let added = 0;
  let duplicates = 0;
  let dropped = 0;
  const dropReasons: Record<string, number> = {};
  const campaigns = new Set<string>();
  let writeBuf: StreakRecord[] = [];

  const flush = async (): Promise<void> => {
    if (writeBuf.length === 0) return;
    const batch = writeBuf;
    writeBuf = [];
    await putRecords(batch);
  };

  await streamFileRows(file, {
    onHeader: (headers) => {
      const v = validateColumns(headers);
      if (!v.ok) {
        throw new Error(
          `File is missing required columns: ${v.missing.join(
            ", ",
          )}. Expected a streak-campaign export (21 or 23 columns).`,
        );
      }
      headerValidated = true;
    },
    onRow: (row) => {
      parsed += 1;
      const { record, dropReason } = deriveRow(row);
      if (!record) {
        dropped += 1;
        const k = dropReason || "unknown";
        dropReasons[k] = (dropReasons[k] || 0) + 1;
        return;
      }
      if (keys.has(record.key)) {
        duplicates += 1;
        return;
      }
      keys.add(record.key);
      acc.add(record);
      campaigns.add(record.campaign);
      added += 1;
      writeBuf.push(record);
    },
    onFlush: async () => {
      if (writeBuf.length >= WRITE_CHUNK) await flush();
    },
    onProgress: (pct, rows) => onProgress?.({ phase: "processing", pct, rowsParsed: rows }),
  });

  onProgress?.({ phase: "saving", pct: 1, rowsParsed: parsed });
  await flush();

  if (!headerValidated) {
    throw new Error("Could not read a header row from the file.");
  }

  // 3) Finalize + persist analytics and the ingest summary.
  const analytics = acc.finalize();
  await setStoredAnalytics(analytics);

  const history = await getIngestHistory();
  const summary: IngestSummary = {
    id: `${Date.now()}-${history.length}`,
    at: Date.now(),
    fileName: file.name,
    rowsParsed: parsed,
    added,
    duplicates,
    dropped,
    dropReasons,
    dateRange: analytics.totals.dateRange
      ? {
          startLabel: analytics.totals.dateRange.startLabel,
          endLabel: analytics.totals.dateRange.endLabel,
        }
      : null,
    campaignsDetected: [...campaigns],
    totalRecordsAfter: analytics.totals.records,
    uniquePurchasersAfter: analytics.totals.uniquePurchasers,
  };
  await pushIngestSummary(summary);

  return { summary, analytics };
}

/**
 * Recompute analytics from everything currently in IndexedDB (bounded memory),
 * persist it, and return it. Used on first load when no cached analytics exist.
 */
export async function recomputeAnalyticsFromDB(): Promise<Analytics> {
  const acc = new AnalyticsAccumulator({ base: ELIGIBLE_BASE });
  await streamStoredRecords((r) => acc.add(r));
  const analytics = acc.finalize();
  await setStoredAnalytics(analytics);
  return analytics;
}

/** Dispatch a file to the right streaming row reader by extension. */
async function streamFileRows(file: File, h: RowHandlers): Promise<void> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    await streamXlsx(file, h);
    return;
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    await streamCsv(file, h);
    return;
  }
  // Legacy binary .xls (small by format — capped at 65,536 rows).
  await streamXlsLegacy(file, h);
}

async function streamCsv(file: File, h: RowHandlers): Promise<void> {
  const Papa = (await import("papaparse")).default;
  let headerSent = false;
  let rows = 0;
  await new Promise<void>((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (hd) => canonicalHeader(hd),
      chunk: (results, parser) => {
        try {
          if (!headerSent) {
            h.onHeader(results.meta.fields ?? []);
            headerSent = true;
          }
          parser.pause();
          for (const row of results.data) {
            rows += 1;
            h.onRow(row);
          }
          const cursor = results.meta.cursor || 0;
          const pct = file.size ? Math.min(1, cursor / file.size) : -1;
          Promise.resolve(h.onFlush?.())
            .then(() => {
              h.onProgress?.(pct, rows);
              parser.resume();
            })
            .catch((e) => {
              parser.abort();
              reject(e instanceof Error ? e : new Error(String(e)));
            });
        } catch (e) {
          parser.abort();
          reject(e instanceof Error ? e : new Error(String(e)));
        }
      },
      complete: () => resolve(),
      error: (err) => reject(err),
    });
  });
  h.onProgress?.(1, rows);
}

async function streamXlsLegacy(file: File, h: RowHandlers): Promise<void> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  let headerIdx = 0;
  const limit = Math.min(aoa.length, 15);
  for (let i = 0; i < limit; i++) {
    const cells = ((aoa[i] as unknown[]) ?? []).map((c) => canonicalHeader(String(c ?? "")));
    const present = new Set(cells);
    if (REQUIRED_COLUMNS.every((rc) => present.has(rc))) {
      headerIdx = i;
      break;
    }
  }
  const headers = ((aoa[headerIdx] as unknown[]) ?? []).map((x) => canonicalHeader(String(x ?? "")));
  h.onHeader(headers);

  let rows = 0;
  for (let i = headerIdx + 1; i < aoa.length; i++) {
    const row = (aoa[i] as unknown[]) ?? [];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const v = row[c];
      obj[headers[c]] = v == null ? "" : String(v);
    }
    rows += 1;
    h.onRow(obj);
    if ((i & 8191) === 0) {
      // eslint-disable-next-line no-await-in-loop
      await h.onFlush?.();
      h.onProgress?.(aoa.length ? i / aoa.length : 1, rows);
    }
  }
  await h.onFlush?.();
  h.onProgress?.(1, rows);
}
