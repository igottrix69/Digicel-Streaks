import type { StreakRecord } from "./analytics/types";

export interface MergeResult {
  records: StreakRecord[];
  added: number;
  duplicates: number;
}

/**
 * Merge incoming records into the master set, de-duplicating by `key` and
 * keeping the whole set sorted chronologically (ascending). Pure + testable.
 */
export function mergeRecords(
  existing: StreakRecord[],
  incoming: StreakRecord[],
): MergeResult {
  const seen = new Set<string>();
  for (const r of existing) seen.add(r.key);

  const out = existing.slice();
  let added = 0;
  let duplicates = 0;

  for (const r of incoming) {
    if (seen.has(r.key)) {
      duplicates += 1;
      continue;
    }
    seen.add(r.key);
    out.push(r);
    added += 1;
  }

  out.sort((a, b) => a.dayIndex - b.dayIndex || a.ts - b.ts);
  return { records: out, added, duplicates };
}

/** De-duplicate a single incoming batch against itself (same key wins once). */
export function dedupeBatch(incoming: StreakRecord[]): {
  records: StreakRecord[];
  duplicates: number;
} {
  const seen = new Set<string>();
  const records: StreakRecord[] = [];
  let duplicates = 0;
  for (const r of incoming) {
    if (seen.has(r.key)) {
      duplicates += 1;
      continue;
    }
    seen.add(r.key);
    records.push(r);
  }
  return { records, duplicates };
}
