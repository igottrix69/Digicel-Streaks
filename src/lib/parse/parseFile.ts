import { ingestFileToDB, type IngestProgress, type IngestResult } from "./core";

export type ParseProgress = IngestProgress;

function runInWorker(
  file: File,
  onProgress?: (p: ParseProgress) => void,
): Promise<IngestResult> {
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
        resolve({ summary: m.summary, analytics: m.analytics });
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

/**
 * Parse + merge a file off the main thread when possible, falling back to the
 * main thread if a worker can't be created. Both paths persist to IndexedDB and
 * return freshly computed analytics; de-duplication keeps a fallback re-run safe.
 */
export async function parseFile(
  file: File,
  onProgress?: (p: ParseProgress) => void,
): Promise<IngestResult> {
  if (typeof Worker !== "undefined") {
    try {
      return await runInWorker(file, onProgress);
    } catch {
      // fall through to main-thread parsing
    }
  }
  return ingestFileToDB(file, onProgress);
}

export const ACCEPTED_EXTENSIONS = [".xls", ".xlsx", ".csv", ".txt"] as const;

export function isAcceptedFile(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
