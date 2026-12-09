import { deriveAll, readRawRows } from "./core";
import type { StreakRecord } from "@/lib/analytics/types";

export interface ParseProgress {
  phase: "reading" | "deriving";
  pct: number;
  rowsParsed: number;
}

export interface ParseOutcome {
  records: StreakRecord[];
  parsed: number;
  dropped: number;
  dropReasons: Record<string, number>;
  campaigns: string[];
  headers: string[];
  viaWorker: boolean;
}

function runInWorker(
  file: File,
  onProgress?: (p: ParseProgress) => void,
): Promise<ParseOutcome> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url));
    } catch (err) {
      reject(err);
      return;
    }
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === "progress") {
        onProgress?.(m as ParseProgress);
      } else if (m.type === "done") {
        resolve({ ...(m as Omit<ParseOutcome, "viaWorker">), viaWorker: true });
        worker.terminate();
      } else if (m.type === "error") {
        reject(new Error(m.message));
        worker.terminate();
      }
    };
    worker.onerror = (err) => {
      reject(err instanceof ErrorEvent ? new Error(err.message) : err);
      worker.terminate();
    };
    worker.postMessage({ file });
  });
}

async function runOnMainThread(
  file: File,
  onProgress?: (p: ParseProgress) => void,
): Promise<ParseOutcome> {
  onProgress?.({ phase: "reading", pct: 0, rowsParsed: 0 });
  const { headers, rawRows } = await readRawRows(file);
  onProgress?.({ phase: "deriving", pct: 0, rowsParsed: 0 });
  const res = deriveAll(rawRows, headers, (pct, rows) =>
    onProgress?.({ phase: "deriving", pct, rowsParsed: rows }),
  );
  if ("error" in res) throw new Error(res.error);
  return { ...res, headers, viaWorker: false };
}

/**
 * Parse a file off the main thread when possible, falling back to the main
 * thread if the worker can't be created (keeps uploads working everywhere).
 */
export async function parseFile(
  file: File,
  onProgress?: (p: ParseProgress) => void,
): Promise<ParseOutcome> {
  if (typeof Worker !== "undefined") {
    try {
      return await runInWorker(file, onProgress);
    } catch {
      // fall through to main-thread parsing
    }
  }
  return runOnMainThread(file, onProgress);
}

export const ACCEPTED_EXTENSIONS = [".xls", ".xlsx", ".csv", ".txt"] as const;

export function isAcceptedFile(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
