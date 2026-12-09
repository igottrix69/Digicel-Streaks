import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Analytics, StreakRecord } from "@/lib/analytics/types";

export interface SecurityEntry {
  id?: number;
  ts: number; // epoch ms
  dateLabel: string; // PNG-local date e.g. "6 Dec 2026"
  timeLabel: string; // PNG-local time e.g. "14:03:21"
  attemptNumber: number; // consecutive failed-attempt counter at the time
}

export interface IngestSummary {
  id: string;
  at: number; // when ingested
  fileName: string;
  rowsParsed: number;
  added: number;
  duplicates: number;
  dropped: number;
  dropReasons: Record<string, number>;
  dateRange: { startLabel: string; endLabel: string } | null;
  campaignsDetected: string[];
  totalRecordsAfter: number;
  uniquePurchasersAfter: number;
}

interface StreaksDB extends DBSchema {
  records: {
    key: string;
    value: StreakRecord;
    indexes: { byTime: [number, number] };
  };
  meta: {
    key: string;
    value: unknown;
  };
  security: {
    key: number;
    value: SecurityEntry;
  };
}

const DB_NAME = "digicel-streaks";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<StreaksDB>> | null = null;

/** IndexedDB is available on both the window and inside Web Workers. */
function getDB(): Promise<IDBPDatabase<StreaksDB>> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available in this environment"));
  }
  if (!dbPromise) {
    dbPromise = openDB<StreaksDB>(DB_NAME, DB_VERSION, {
      upgrade(db, _oldVersion, _newVersion, tx) {
        if (!db.objectStoreNames.contains("records")) {
          const store = db.createObjectStore("records", { keyPath: "key" });
          store.createIndex("byTime", ["dayIndex", "ts"]);
        } else {
          const store = tx.objectStore("records");
          if (!store.indexNames.contains("byTime")) {
            store.createIndex("byTime", ["dayIndex", "ts"]);
          }
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta");
        }
        if (!db.objectStoreNames.contains("security")) {
          db.createObjectStore("security", { keyPath: "id", autoIncrement: true });
        }
      },
    });
  }
  return dbPromise;
}

// ---------------- records ----------------

export async function countRecords(): Promise<number> {
  const db = await getDB();
  return db.count("records");
}

/**
 * Stream every stored record through a callback within a single read transaction,
 * never materialising them all as an array. Used to seed the analytics engine and
 * the de-dup key set at ingest time. Returns the number of records visited.
 */
export async function streamStoredRecords(
  onRecord: (r: StreakRecord) => void,
): Promise<number> {
  const db = await getDB();
  let n = 0;
  let cursor = await db.transaction("records").store.openCursor();
  while (cursor) {
    onRecord(cursor.value);
    n += 1;
    // eslint-disable-next-line no-await-in-loop
    cursor = await cursor.continue();
  }
  return n;
}

/** Bulk-insert records (callers pass already-deduped records), chunked by transaction. */
export async function putRecords(records: StreakRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await getDB();
  const CHUNK = 5000;
  for (let i = 0; i < records.length; i += CHUNK) {
    const slice = records.slice(i, i + CHUNK);
    const tx = db.transaction("records", "readwrite");
    const store = tx.objectStore("records");
    for (const r of slice) store.put(r);
    // eslint-disable-next-line no-await-in-loop
    await tx.done;
  }
}

export async function clearRecords(): Promise<void> {
  const db = await getDB();
  await db.clear("records");
  await setMeta("ingestHistory", []);
  await setMeta("lastIngest", null);
  await setMeta("analytics", null);
}

// ---------------- Raw Data paging ----------------

export interface RawFilter {
  campaign?: string; // "all" | "K3" | "K5" | "Other"
  status?: string; // "all" | "SUCCESS" | "FAILED"
  dateKey?: string; // "all" | 'YYYY-MM-DD'
  search?: string;
}

function matchesFilter(r: StreakRecord, f: RawFilter, q: string): boolean {
  if (f.campaign && f.campaign !== "all" && r.campaign !== f.campaign) return false;
  if (f.status && f.status !== "all" && r.status !== f.status) return false;
  if (f.dateKey && f.dateKey !== "all" && r.dateKey !== f.dateKey) return false;
  if (q) {
    const hay = `${r.msisdn} ${r.featureName} ${r.deliverableName} ${r.errorType} ${r.eventID}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

/**
 * Return the primary keys of records matching a filter, in chronological order.
 * The caller caches this per filter and pages over it (cheap), fetching only the
 * visible page's full records via getRecordsByKeys — so a huge table never loads
 * whole into memory.
 */
export async function queryKeys(filter: RawFilter): Promise<string[]> {
  const db = await getDB();
  const q = (filter.search ?? "").trim().toLowerCase();
  const keys: string[] = [];
  let cursor = await db.transaction("records").store.index("byTime").openCursor();
  while (cursor) {
    const r = cursor.value;
    if (matchesFilter(r, filter, q)) keys.push(r.key);
    // eslint-disable-next-line no-await-in-loop
    cursor = await cursor.continue();
  }
  return keys;
}

/**
 * Fast page for the unfiltered Raw Data view: walk the chronological index,
 * skip to the offset, and read only the page's worth of records — no full scan.
 */
export async function getRecordsPageByTime(
  offset: number,
  limit: number,
): Promise<StreakRecord[]> {
  const db = await getDB();
  const out: StreakRecord[] = [];
  let cursor = await db.transaction("records").store.index("byTime").openCursor();
  if (cursor && offset > 0) cursor = await cursor.advance(offset);
  while (cursor && out.length < limit) {
    out.push(cursor.value);
    // eslint-disable-next-line no-await-in-loop
    cursor = await cursor.continue();
  }
  return out;
}

export async function getRecordsByKeys(keys: string[]): Promise<StreakRecord[]> {
  if (keys.length === 0) return [];
  const db = await getDB();
  const tx = db.transaction("records");
  const store = tx.objectStore("records");
  const out = await Promise.all(keys.map((k) => store.get(k)));
  await tx.done;
  return out.filter((r): r is StreakRecord => Boolean(r));
}

/** Stream all records in chronological order (used by export). */
export async function streamRecordsByTime(
  onRecord: (r: StreakRecord) => void,
): Promise<number> {
  const db = await getDB();
  let n = 0;
  let cursor = await db.transaction("records").store.index("byTime").openCursor();
  while (cursor) {
    onRecord(cursor.value);
    n += 1;
    // eslint-disable-next-line no-await-in-loop
    cursor = await cursor.continue();
  }
  return n;
}

// ---------------- meta ----------------

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get("meta", key)) as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put("meta", value, key);
}

export async function getStoredAnalytics(): Promise<Analytics | undefined> {
  const a = await getMeta<Analytics | null>("analytics");
  return a ?? undefined;
}

export async function setStoredAnalytics(analytics: Analytics | null): Promise<void> {
  await setMeta("analytics", analytics);
}

export async function pushIngestSummary(summary: IngestSummary): Promise<void> {
  const history = (await getMeta<IngestSummary[]>("ingestHistory")) ?? [];
  history.push(summary);
  await setMeta("ingestHistory", history.slice(-50)); // keep last 50
  await setMeta("lastIngest", summary);
}

export async function getIngestHistory(): Promise<IngestSummary[]> {
  return (await getMeta<IngestSummary[]>("ingestHistory")) ?? [];
}

// ---------------- security log ----------------

export async function addSecurityEntry(entry: SecurityEntry): Promise<void> {
  const db = await getDB();
  await db.add("security", entry);
}

export async function getSecurityLog(): Promise<SecurityEntry[]> {
  const db = await getDB();
  const all = await db.getAll("security");
  all.sort((a, b) => b.ts - a.ts);
  return all;
}

export async function clearSecurityLog(): Promise<void> {
  const db = await getDB();
  await db.clear("security");
}

// ---------------- storage quota ----------------

export interface StorageInfo {
  usage: number;
  quota: number;
  pct: number;
}

export async function getStorageInfo(): Promise<StorageInfo | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  return { usage, quota, pct: quota ? usage / quota : 0 };
}
