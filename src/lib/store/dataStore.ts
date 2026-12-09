"use client";

import { create } from "zustand";
import { emptyAnalytics, ELIGIBLE_BASE } from "@/lib/analytics";
import type { Analytics } from "@/lib/analytics/types";
import {
  clearRecords,
  countRecords,
  getIngestHistory,
  getStorageInfo,
  getStoredAnalytics,
  type IngestSummary,
  type StorageInfo,
} from "@/lib/db/idb";
import { parseFile, type ParseProgress } from "@/lib/parse/parseFile";
import { recomputeAnalyticsFromDB } from "@/lib/parse/core";

interface DataState {
  loaded: boolean;
  /** Full dataset lives in IndexedDB; only the computed analytics are held here. */
  analytics: Analytics;
  recordCount: number;
  /** Bumps whenever the stored dataset changes, so IDB-backed views refetch. */
  dataVersion: number;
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
  analytics: emptyAnalytics(),
  recordCount: 0,
  dataVersion: 0,
  lastIngest: null,
  ingestHistory: [],
  storage: null,
  ingesting: false,
  progress: null,
  error: null,

  init: async () => {
    if (get().loaded) return;
    try {
      const [stored, ingestHistory, storage, recordCount] = await Promise.all([
        getStoredAnalytics(),
        getIngestHistory(),
        getStorageInfo(),
        countRecords(),
      ]);
      let analytics = stored ?? emptyAnalytics(ELIGIBLE_BASE);
      if (!stored && recordCount > 0) {
        // Legacy data with no cached analytics — compute once (bounded memory).
        analytics = await recomputeAnalyticsFromDB();
      }
      set({
        analytics,
        recordCount,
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
      const { summary, analytics } = await parseFile(file, (p) => set({ progress: p }));
      const storage = await getStorageInfo();
      set((s) => ({
        analytics,
        recordCount: analytics.totals.records,
        dataVersion: s.dataVersion + 1,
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
    set((s) => ({
      analytics: emptyAnalytics(),
      recordCount: 0,
      dataVersion: s.dataVersion + 1,
      lastIngest: null,
      ingestHistory: [],
      error: null,
    }));
    await get().refreshStorage();
  },

  refreshStorage: async () => {
    const storage = await getStorageInfo();
    set({ storage });
  },
}));
