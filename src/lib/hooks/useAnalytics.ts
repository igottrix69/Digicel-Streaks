"use client";

import { useDataStore } from "@/lib/store/dataStore";

export function useAnalytics() {
  const analytics = useDataStore((s) => s.analytics);
  const loaded = useDataStore((s) => s.loaded);
  return { analytics, loaded, empty: analytics.empty };
}
