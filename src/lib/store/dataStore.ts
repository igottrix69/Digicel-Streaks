"use client";

import { create } from "zustand";
import { computeAnalytics, emptyAnalytics, ELIGIBLE_BASE } from "@/lib/analytics";
import type { Analytics, StreakRecord } from "@/lib/analytics/types";
import {
  clearRecords,
  getIngestHistory,
  getStorageInfo,
  loadAllRecords,
  pushIngestSummary,
  putRecords,
  type IngestSummary,
  type StorageInfo,
} from "@/lib/db/idb";
import { parseFile, type ParseProgress } from "@/lib/parse/parseFile";

interface DataState {
  loaded: boolean;
  records: StreakRecord[];
  analytics: Analytics;
  lastIngest: IngestSummary | null;
  ingestHistory: IngestSummary[];
  storage: StorageInfo | null;
  ingesting: boolean;
  progress: ParseProgress | null;
  error: string | null;

  init: () => Promise<void>;
  ingest: (file: File) => Promise<IngestSummary>;
  clearAll: () => Promise<void>;
  refreshStorage: () => Promise<void>;
}

export const useDataStore = create<DataState>((set, get) => ({
  loaded: false,
  records: [],
  analytics: emptyAnalytics(),
  lastIngest: null,
  ingestHistory: [],
  storage: null,
  ingesting: false,
  progress: null,
  error: null,

  init: async () => {
    if (get().loaded) return;
    try {
      const [records, ingestHistory, storage] = await Promise.all([
        loadAllRecords(),
        getIngestHistory(),
        getStorageInfo(),
      ]);
      set({
        records,
        analytics: computeAnalytics(records, { base: ELIGIBLE_BASE }),
        ingestHistory,
        lastIngest: ingestHistory[ingestHistory.length - 1] ?? null,
        storage,
        loaded: true,
      });
    } catch (e) {
      set({
        loaded: true,
        error: e instanceof Error ? e.message : "Failed to load stored data",
      });
    }
  },

  ingest: async (file: File) => {
    set({ ingesting: true, progress: null, error: null });
    try {
      const outcome = await parseFile(file, (p) => set({ progress: p }));

      // De-dup incoming against the existing master + within the batch.
      const existingKeys = new Set(get().records.map((r) => r.key));
      const batchSeen = new Set<string>();
      const added: StreakRecord[] = [];
      let duplicates = 0;
      for (const r of outcome.records) {
        if (existingKeys.has(r.key) || batchSeen.has(r.key)) {
          duplicates += 1;
          continue;
        }
        batchSeen.add(r.key);
        added.push(r);
      }

      await putRecords(added);

      const merged = [...get().records, ...added].sort(
        (a, b) => a.dayIndex - b.dayIndex || a.ts - b.ts,
      );
      const analytics = computeAnalytics(merged, { base: ELIGIBLE_BASE });

      const summary: IngestSummary = {
        id: `${Date.now()}`,
        at: Date.now(),
        fileName: file.name,
        rowsParsed: outcome.parsed,
        added: added.length,
        duplicates,
        dropped: outcome.dropped,
        dropReasons: outcome.dropReasons,
        dateRange: analytics.totals.dateRange
          ? {
              startLabel: analytics.totals.dateRange.startLabel,
              endLabel: analytics.totals.dateRange.endLabel,
            }
          : null,
        campaignsDetected: outcome.campaigns,
        totalRecordsAfter: merged.length,
        uniquePurchasersAfter: analytics.totals.uniquePurchasers,
      };

      await pushIngestSummary(summary);
      const storage = await getStorageInfo();

      set((s) => ({
        records: merged,
        analytics,
        lastIngest: summary,
        ingestHistory: [...s.ingestHistory, summary].slice(-50),
        ingesting: false,
        progress: null,
        storage,
      }));
      return summary;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to process file";
      set({ ingesting: false, progress: null, error: message });
      throw new Error(message);
    }
  },

  clearAll: async () => {
    await clearRecords();
    set({
      records: [],
      analytics: emptyAnalytics(),
      lastIngest: null,
      ingestHistory: [],
      error: null,
    });
    await get().refreshStorage();
  },

  refreshStorage: async () => {
    const storage = await getStorageInfo();
    set({ storage });
  },
}));
