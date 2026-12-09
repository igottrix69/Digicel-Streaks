import { ELIGIBLE_BASE } from "./constants";
import { anchorDayIndex, dayIndexToKey, dayIndexToLabel, pngParts } from "./derive";
import type {
  Analytics,
  BonusAnalysis,
  Campaign,
  CampaignTotals,
  CohortFunnel,
  DayRow,
  ErrorAnalysis,
  ErrorDayRow,
  NamedCount,
  Scope,
  StreakBehaviour,
  StreakBucket,
  StreakDistribution,
  Status,
  Totals,
} from "./types";

/**
 * Minimal per-record shape the accumulator needs. A full StreakRecord satisfies
 * it, but so does a lean record streamed from IndexedDB — which is what lets us
 * compute analytics over hundreds of thousands of rows without ever holding them
 * all in memory.
 */
export interface AccRecord {
  campaign: Campaign;
  status: Status;
  msisdn: string;
  dayIndex: number;
  dateKey: string;
  ts: number;
  bonusType: string;
  streakDayNum: number | null;
  errorType: string;
}

/** Longest run of consecutive day indices in a set. */
export function maxConsecutive(days: Set<number> | number[]): number {
  const arr = Array.from(days).sort((a, b) => a - b);
  if (arr.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === arr[i - 1] + 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else if (arr[i] !== arr[i - 1]) {
      cur = 1;
    }
  }
  return best;
}

/** Length of the consecutive run starting exactly at `anchor`. */
function runFromAnchor(days: Set<number>, anchor: number): number {
  let n = 0;
  while (days.has(anchor + n)) n += 1;
  return n;
}

function emptyCampaignTotals(c: Campaign): CampaignTotals {
  return {
    campaign: c,
    records: 0,
    success: 0,
    failed: 0,
    successRate: 0,
    uniquePurchasers: 0,
    reachPct: 0,
  };
}

function emptyDistribution(scope: Scope): StreakDistribution {
  return { scope, totalCustomers: 0, buckets: [] };
}

export function emptyAnalytics(base = ELIGIBLE_BASE): Analytics {
  const funnel = (campaign: "K3" | "K5"): CohortFunnel => ({
    campaign,
    anchorLabel: "",
    anchorPresent: false,
    cohortSize: 0,
    steps: [],
    partial: true,
    note: "No data uploaded yet.",
  });
  return {
    base,
    totals: {
      records: 0,
      success: 0,
      failed: 0,
      successRate: 0,
      uniquePurchasers: 0,
      reachPct: 0,
      k3: emptyCampaignTotals("K3"),
      k5: emptyCampaignTotals("K5"),
      other: emptyCampaignTotals("Other"),
      combinedK3K5Reach: 0,
      combinedK3K5ReachPct: 0,
      overlap: 0,
      dateRange: null,
    },
    days: [],
    distribution: {
      combined: emptyDistribution("combined"),
      K3: emptyDistribution("K3"),
      K5: emptyDistribution("K5"),
    },
    behaviour: {
      totalUnique: 0,
      singleDayOnly: 0,
      multiDay: 0,
      noGapAll: 0,
      noGapMultiOnly: 0,
      gap: 0,
    },
    funnels: { K3: funnel("K3"), K5: funnel("K5") },
    bonus: { totalSuccess: 0, byBonus: [], byStreakDay: [], byDay: {} },
    errors: {
      totalFailed: 0,
      byError: [],
      byCampaign: { K3: 0, K5: 0, Other: 0 },
      byDay: [],
      dayByError: {},
    },
    campaignDay: { K3: null, K5: null },
    empty: true,
  };
}

interface DayAgg {
  dayIndex: number;
  records: number;
  success: number;
  failed: number;
  k3Success: number;
  k5Success: number;
  k3Set: Set<string>;
  k5Set: Set<string>;
  combinedSet: Set<string>;
}

function bucketsFromCounts(
  counts: number[], // index 1..6 populated
  total: number,
  scope: Scope,
): StreakDistribution {
  const labels = ["", "Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6+"];
  const buckets: StreakBucket[] = [];
  // suffix sums for "reached at least Day N"
  const atLeast: number[] = new Array(8).fill(0);
  for (let b = 6; b >= 1; b--) atLeast[b] = atLeast[b + 1] + (counts[b] || 0);
  for (let b = 1; b <= 6; b++) {
    const customers = counts[b] || 0;
    buckets.push({
      bucket: b,
      label: labels[b],
      customers,
      pctOfTotal: total ? customers / total : 0,
      cumulativePct: total ? atLeast[b] / total : 0,
    });
  }
  return { scope, totalCustomers: total, buckets };
}

export interface ComputeOptions {
  base?: number;
}

/**
 * Streaming analytics engine. Feed it records one at a time with `add()` (from an
 * array, a worker parse loop, or an IndexedDB cursor) then call `finalize()`.
 * Memory scales with *distinct purchasers*, not the number of rows, so it handles
 * very large datasets without materialising them.
 */
export class AnalyticsAccumulator {
  private base: number;

  private totalRecords = 0;
  private totalSuccess = 0;
  private totalFailed = 0;

  private camp: Record<Campaign, { records: number; success: number; failed: number }> = {
    K3: { records: 0, success: 0, failed: 0 },
    K5: { records: 0, success: 0, failed: 0 },
    Other: { records: 0, success: 0, failed: 0 },
  };

  private successAll = new Set<string>();
  private successK3 = new Set<string>();
  private successK5 = new Set<string>();

  private dayMap = new Map<number, DayAgg>();
  private msisdnDays = new Map<string, Set<number>>();
  private msisdnCamp = new Map<string, { K3: number; K5: number; Other: number }>();

  private bonusByName = new Map<string, number>();
  private bonusByStreak = new Map<number, number>();
  private bonusUnknownStreak = 0;
  private bonusByDay: Record<string, Record<string, number>> = {};

  private errByName = new Map<string, number>();
  private errByDayAgg = new Map<number, { failed: number; K3: number; K5: number; Other: number }>();
  private dayByError: Record<string, Record<string, number>> = {};

  private minDay = Infinity;
  private maxDay = -Infinity;
  private minTs = Infinity;

  constructor(opts: ComputeOptions = {}) {
    this.base = opts.base ?? ELIGIBLE_BASE;
  }

  private getDay(di: number): DayAgg {
    let d = this.dayMap.get(di);
    if (!d) {
      d = {
        dayIndex: di,
        records: 0,
        success: 0,
        failed: 0,
        k3Success: 0,
        k5Success: 0,
        k3Set: new Set(),
        k5Set: new Set(),
        combinedSet: new Set(),
      };
      this.dayMap.set(di, d);
    }
    return d;
  }

  add(r: AccRecord): void {
    this.totalRecords += 1;
    this.camp[r.campaign].records += 1;
    if (r.dayIndex < this.minDay) this.minDay = r.dayIndex;
    if (r.dayIndex > this.maxDay) this.maxDay = r.dayIndex;
    if (r.ts < this.minTs) this.minTs = r.ts;

    const day = this.getDay(r.dayIndex);
    day.records += 1;

    if (r.status === "SUCCESS") {
      this.totalSuccess += 1;
      this.camp[r.campaign].success += 1;
      day.success += 1;
      this.successAll.add(r.msisdn);

      day.combinedSet.add(r.msisdn);
      if (r.campaign === "K3") {
        day.k3Success += 1;
        day.k3Set.add(r.msisdn);
        this.successK3.add(r.msisdn);
      } else if (r.campaign === "K5") {
        day.k5Success += 1;
        day.k5Set.add(r.msisdn);
        this.successK5.add(r.msisdn);
      }

      let days = this.msisdnDays.get(r.msisdn);
      if (!days) {
        days = new Set();
        this.msisdnDays.set(r.msisdn, days);
      }
      days.add(r.dayIndex);
      let tally = this.msisdnCamp.get(r.msisdn);
      if (!tally) {
        tally = { K3: 0, K5: 0, Other: 0 };
        this.msisdnCamp.set(r.msisdn, tally);
      }
      tally[r.campaign] += 1;

      const bn = r.bonusType || "Unknown";
      this.bonusByName.set(bn, (this.bonusByName.get(bn) || 0) + 1);
      if (r.streakDayNum != null) {
        this.bonusByStreak.set(r.streakDayNum, (this.bonusByStreak.get(r.streakDayNum) || 0) + 1);
      } else {
        this.bonusUnknownStreak += 1;
      }
      const bd = (this.bonusByDay[r.dateKey] ||= {});
      bd[bn] = (bd[bn] || 0) + 1;
    } else {
      this.totalFailed += 1;
      this.camp[r.campaign].failed += 1;
      day.failed += 1;

      const en = r.errorType || "Unknown";
      this.errByName.set(en, (this.errByName.get(en) || 0) + 1);
      let ed = this.errByDayAgg.get(r.dayIndex);
      if (!ed) {
        ed = { failed: 0, K3: 0, K5: 0, Other: 0 };
        this.errByDayAgg.set(r.dayIndex, ed);
      }
      ed.failed += 1;
      ed[r.campaign] += 1;
      const dbe = (this.dayByError[r.dateKey] ||= {});
      dbe[en] = (dbe[en] || 0) + 1;
    }
  }

  get count(): number {
    return this.totalRecords;
  }

  finalize(): Analytics {
    const base = this.base;
    if (this.totalRecords === 0) return emptyAnalytics(base);

    const {
      camp,
      successAll,
      successK3,
      successK5,
      dayMap,
      msisdnDays,
      msisdnCamp,
      bonusByName,
      bonusByStreak,
      bonusUnknownStreak,
      bonusByDay,
      errByName,
      errByDayAgg,
      dayByError,
      minDay,
      maxDay,
      minTs,
      totalRecords,
      totalSuccess,
      totalFailed,
    } = this;

    // ---- campaign assignment per msisdn (customer belongs to one campaign) ----
    const assignedCampaign = new Map<string, Campaign>();
    for (const [m, t] of msisdnCamp) {
      let c: Campaign = "Other";
      if (t.K3 >= t.K5 && t.K3 >= t.Other && t.K3 > 0) c = "K3";
      else if (t.K5 >= t.K3 && t.K5 >= t.Other && t.K5 > 0) c = "K5";
      else if (t.Other > 0) c = "Other";
      assignedCampaign.set(m, c);
    }

    // ---- totals ----
    const overlap = (() => {
      let o = 0;
      const [small, big] =
        successK3.size <= successK5.size ? [successK3, successK5] : [successK5, successK3];
      for (const m of small) if (big.has(m)) o += 1;
      return o;
    })();
    const combinedK3K5 = successK3.size + successK5.size - overlap;

    const mkCampaignTotals = (c: Campaign, uniques: number): CampaignTotals => ({
      campaign: c,
      records: camp[c].records,
      success: camp[c].success,
      failed: camp[c].failed,
      successRate: camp[c].records ? camp[c].success / camp[c].records : 0,
      uniquePurchasers: uniques,
      reachPct: uniques / base,
    });

    const successOther = new Set<string>();
    for (const [m, c] of assignedCampaign) if (c === "Other") successOther.add(m);

    const dateRange =
      totalRecords > 0 && Number.isFinite(minDay)
        ? {
            startKey: dayIndexToKey(minDay),
            endKey: dayIndexToKey(maxDay),
            startLabel: dayIndexToLabel(minDay),
            endLabel: dayIndexToLabel(maxDay),
            days: maxDay - minDay + 1,
          }
        : null;

    const totals: Totals = {
      records: totalRecords,
      success: totalSuccess,
      failed: totalFailed,
      successRate: totalRecords ? totalSuccess / totalRecords : 0,
      uniquePurchasers: successAll.size,
      reachPct: successAll.size / base,
      k3: mkCampaignTotals("K3", successK3.size),
      k5: mkCampaignTotals("K5", successK5.size),
      other: mkCampaignTotals("Other", successOther.size),
      combinedK3K5Reach: combinedK3K5,
      combinedK3K5ReachPct: combinedK3K5 / base,
      overlap,
      dateRange,
    };

    // ---- day rows (sorted, running reach) ----
    const sortedDayIdx = Array.from(dayMap.keys()).sort((a, b) => a - b);
    const days: DayRow[] = [];
    const runningUnion = new Set<string>();
    let prevCombined: number | null = null;
    for (const di of sortedDayIdx) {
      const d = dayMap.get(di)!;
      for (const m of d.combinedSet) runningUnion.add(m);
      const combinedUniques = d.combinedSet.size;
      const dodChange = prevCombined == null ? null : combinedUniques - prevCombined;
      const dodPct =
        prevCombined == null || prevCombined === 0
          ? null
          : (combinedUniques - prevCombined) / prevCombined;
      days.push({
        dateKey: dayIndexToKey(di),
        dateLabel: dayIndexToLabel(di),
        dayIndex: di,
        records: d.records,
        success: d.success,
        failed: d.failed,
        k3Uniques: d.k3Set.size,
        k5Uniques: d.k5Set.size,
        combinedUniques,
        k3Success: d.k3Success,
        k5Success: d.k5Success,
        dodChange,
        dodPct,
        dailyEngagementPct: combinedUniques / base,
        runningReachPct: runningUnion.size / base,
        dipped: dodChange != null && dodChange < 0,
      });
      prevCombined = combinedUniques;
    }

    // ---- streak distribution per scope ----
    const countsFor = (filter: (m: string) => boolean) => {
      const counts = new Array(8).fill(0);
      let total = 0;
      for (const [m, set] of msisdnDays) {
        if (!filter(m)) continue;
        const run = maxConsecutive(set);
        if (run <= 0) continue;
        counts[Math.min(run, 6)] += 1;
        total += 1;
      }
      return { counts, total };
    };
    const combinedC = countsFor(() => true);
    const k3C = countsFor((m) => assignedCampaign.get(m) === "K3");
    const k5C = countsFor((m) => assignedCampaign.get(m) === "K5");
    const distribution: Record<Scope, StreakDistribution> = {
      combined: bucketsFromCounts(combinedC.counts, combinedC.total, "combined"),
      K3: bucketsFromCounts(k3C.counts, k3C.total, "K3"),
      K5: bucketsFromCounts(k5C.counts, k5C.total, "K5"),
    };

    // ---- behaviour ----
    const behaviour: StreakBehaviour = {
      totalUnique: msisdnDays.size,
      singleDayOnly: 0,
      multiDay: 0,
      noGapAll: 0,
      noGapMultiOnly: 0,
      gap: 0,
    };
    for (const set of msisdnDays.values()) {
      const n = set.size;
      let lo = Infinity;
      let hi = -Infinity;
      for (const d of set) {
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      const span = hi - lo + 1;
      const noGap = span === n;
      if (n === 1) behaviour.singleDayOnly += 1;
      else behaviour.multiDay += 1;
      if (noGap) {
        behaviour.noGapAll += 1;
        if (n > 1) behaviour.noGapMultiOnly += 1;
      } else {
        behaviour.gap += 1;
      }
    }

    // ---- year + anchors ----
    const year = pngParts(minTs).y;
    const anchorK3 = anchorDayIndex("K3", year);
    const anchorK5 = anchorDayIndex("K5", year);

    const buildFunnel = (campaign: "K3" | "K5", anchor: number): CohortFunnel => {
      const anchorPresent = dayMap.has(anchor);
      const cohort: Set<string> = new Set();
      for (const [m, set] of msisdnDays) {
        if (assignedCampaign.get(m) !== campaign) continue;
        if (set.has(anchor)) cohort.add(m);
      }
      const lastDay = Number.isFinite(maxDay) ? maxDay : anchor;
      const maxN = Math.max(1, Math.min(10, lastDay - anchor + 1));
      const stepCounts = new Array(maxN + 1).fill(0);
      for (const m of cohort) {
        const run = runFromAnchor(msisdnDays.get(m)!, anchor);
        for (let n = 1; n <= Math.min(run, maxN); n++) stepCounts[n] += 1;
      }
      const steps = [];
      for (let n = 1; n <= maxN; n++) {
        steps.push({
          day: n,
          label: `Day ${n}`,
          customers: stepCounts[n],
          pctOfCohort: cohort.size ? stepCounts[n] / cohort.size : 0,
        });
      }
      const partial = !anchorPresent || cohort.size < 100;
      let note: string;
      if (!anchorPresent) {
        note = `Day-1 (${dayIndexToLabel(anchor)}) is not in the uploaded data, so this cohort is incomplete. Upload the campaign's opening day for a true funnel.`;
      } else if (cohort.size === 0) {
        note = `No ${campaign} purchasers found on Day-1 (${dayIndexToLabel(anchor)}).`;
      } else if (cohort.size < 100) {
        note = `Small Day-1 cohort (${cohort.size.toLocaleString()}) — read retention % with caution.`;
      } else {
        note = `Cohort = ${campaign} customers who purchased on Day-1 (${dayIndexToLabel(
          anchor,
        )}); each step requires a purchase on every consecutive day since.`;
      }
      return {
        campaign,
        anchorLabel: dayIndexToLabel(anchor),
        anchorPresent,
        cohortSize: cohort.size,
        steps,
        partial,
        note,
      };
    };

    const funnels = {
      K3: buildFunnel("K3", anchorK3),
      K5: buildFunnel("K5", anchorK5),
    };

    // ---- bonus ----
    const byBonus: NamedCount[] = Array.from(bonusByName.entries())
      .map(([name, count]) => ({ name, count, pct: totalSuccess ? count / totalSuccess : 0 }))
      .sort((a, b) => b.count - a.count);
    const byStreakDay: NamedCount[] = Array.from(bonusByStreak.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([n, count]) => ({ name: `Day ${n}`, count, pct: totalSuccess ? count / totalSuccess : 0 }));
    if (bonusUnknownStreak > 0) {
      byStreakDay.push({
        name: "Unknown",
        count: bonusUnknownStreak,
        pct: totalSuccess ? bonusUnknownStreak / totalSuccess : 0,
      });
    }
    const bonus: BonusAnalysis = {
      totalSuccess,
      byBonus,
      byStreakDay,
      byDay: bonusByDay,
    };

    // ---- errors ----
    const byError: NamedCount[] = Array.from(errByName.entries())
      .map(([name, count]) => ({ name, count, pct: totalFailed ? count / totalFailed : 0 }))
      .sort((a, b) => b.count - a.count);
    const errByDay: ErrorDayRow[] = sortedDayIdx
      .filter((di) => errByDayAgg.has(di))
      .map((di) => {
        const e = errByDayAgg.get(di)!;
        return {
          dateKey: dayIndexToKey(di),
          dateLabel: dayIndexToLabel(di),
          failed: e.failed,
          k3: e.K3,
          k5: e.K5,
          other: e.Other,
        };
      });
    const errors: ErrorAnalysis = {
      totalFailed,
      byError,
      byCampaign: { K3: camp.K3.failed, K5: camp.K5.failed, Other: camp.Other.failed },
      byDay: errByDay,
      dayByError,
    };

    return {
      base,
      totals,
      days,
      distribution,
      behaviour,
      funnels,
      bonus,
      errors,
      campaignDay: {
        K3: Number.isFinite(maxDay) ? maxDay - anchorK3 + 1 : null,
        K5: Number.isFinite(maxDay) ? maxDay - anchorK5 + 1 : null,
      },
      empty: false,
    };
  }
}

/**
 * The single source of truth. Takes merged, derived records and returns every
 * section's numbers. Pure — safe to call from a worker, the store, or tests.
 */
export function computeAnalytics(records: AccRecord[], opts: ComputeOptions = {}): Analytics {
  const acc = new AnalyticsAccumulator(opts);
  for (const r of records) acc.add(r);
  return acc.finalize();
}
