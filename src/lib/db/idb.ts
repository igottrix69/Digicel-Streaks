import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { StreakRecord } from "@/lib/analytics/types";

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
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<StreaksDB>> | null = null;

function getDB(): Promise<IDBPDatabase<StreaksDB>> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("IndexedDB is only available in the browser"));
  }
  if (!dbPromise) {
    dbPromise = openDB<StreaksDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("records")) {
          db.createObjectStore("records", { keyPath: "key" });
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

export async function loadAllRecords(): Promise<StreakRecord[]> {
  const db = await getDB();
  const all = await db.getAll("records");
  all.sort((a, b) => a.dayIndex - b.dayIndex || a.ts - b.ts);
  return all;
}

export async function loadAllKeys(): Promise<Set<string>> {
  const db = await getDB();
  const keys = (await db.getAllKeys("records")) as string[];
  return new Set(keys);
}

export async function countRecords(): Promise<number> {
  const db = await getDB();
  return db.count("records");
}

/** Bulk-insert new records (callers pass already-deduped records). */
export async function putRecords(records: StreakRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await getDB();
  const CHUNK = 5000;
  for (let i = 0; i < records.length; i += CHUNK) {
    const slice = records.slice(i, i + CHUNK);
    const tx = db.transaction("records", "readwrite");
    const store = tx.objectStore("records");
    for (const r of slice) {
      // eslint-disable-next-line no-await-in-loop
      store.put(r);
    }
    // eslint-disable-next-line no-await-in-loop
    await tx.done;
  }
}

export async function clearRecords(): Promise<void> {
  const db = await getDB();
  await db.clear("records");
  await setMeta("ingestHistory", []);
  await setMeta("lastIngest", null);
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

export async function pushIngestSummary(summary: IngestSummary): Promise<void> {
  const history = (await getMeta<IngestSummary[]>("ingestHistory")) ?? [];
  history.push(summary);
  // keep last 50
  await setMeta("ingestHistory", history.slice(-50));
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
