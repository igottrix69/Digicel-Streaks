import { describe, expect, it } from "vitest";
import { deriveRow } from "./derive";
import { computeAnalytics, maxConsecutive } from "./metrics";
import { mergeRecords } from "../merge";
import type { StreakRecord } from "./types";

const BASE = 1_820_000;

function rec(
  msisdn: string,
  dateISO: string,
  campaign: "K3" | "K5",
  status: "Delivered" | "Failed" = "Delivered",
  extra: Record<string, string> = {},
): StreakRecord {
  const featureName = campaign === "K3" ? "Streak Variant 4" : "Streak Variant 2";
  const res = deriveRow({
    featureName,
    msisdn,
    eventDatetime: dateISO,
    deliveryStatus: status,
    origin: "Day 1",
    deliverableName: "Bonus A",
    returnCodeDescription: status === "Failed" ? "Insufficient balance" : "",
    eventID: `${msisdn}-${dateISO}-${status}`,
    ...extra,
  });
  if (!res.record) throw new Error(`fixture row dropped: ${res.dropReason}`);
  return res.record;
}

// Fixture (year 2026; K3 Day-1 = 20 Nov, K5 Day-1 = 18 Nov)
function fixture(): StreakRecord[] {
  return [
    // A (K3): 20,21,22 -> run 3, no-gap multi
    rec("A", "2026-11-20T10:00:00+1000", "K3"),
    rec("A", "2026-11-21T10:00:00+1000", "K3"),
    rec("A", "2026-11-22T10:00:00+1000", "K3"),
    // B (K3): 20,22 -> gap, run 1
    rec("B", "2026-11-20T10:00:00+1000", "K3"),
    rec("B", "2026-11-22T10:00:00+1000", "K3"),
    // C (K3): 20 only -> single-day
    rec("C", "2026-11-20T10:00:00+1000", "K3"),
    // D (K5): 18,19 -> run 2, no-gap multi
    rec("D", "2026-11-18T10:00:00+1000", "K5"),
    rec("D", "2026-11-19T10:00:00+1000", "K5"),
    // E (K3): 21 FAILED -> not a purchaser
    rec("E", "2026-11-21T10:00:00+1000", "K3", "Failed"),
  ];
}

describe("maxConsecutive", () => {
  it("finds the longest consecutive run", () => {
    expect(maxConsecutive([20, 21, 22])).toBe(3);
    expect(maxConsecutive([20, 22])).toBe(1);
    expect(maxConsecutive([18, 19])).toBe(2);
    expect(maxConsecutive([])).toBe(0);
    expect(maxConsecutive([5, 5, 6])).toBe(2);
  });
});

describe("totals & success rule", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("counts records / success / failed", () => {
    expect(a.totals.records).toBe(9);
    expect(a.totals.success).toBe(8);
    expect(a.totals.failed).toBe(1);
    expect(a.totals.successRate).toBeCloseTo(8 / 9, 6);
  });
  it("FAILED rows never count as purchasers", () => {
    // E only has a failed row -> not in unique purchasers
    expect(a.totals.uniquePurchasers).toBe(4); // A,B,C,D
  });
  it("unique purchasers is a true distinct count, NOT the sum of daily uniques", () => {
    const sumDaily = a.days.reduce((s, d) => s + d.combinedUniques, 0);
    expect(sumDaily).toBe(8); // 1+1+3+1+2
    expect(a.totals.uniquePurchasers).toBe(4);
    expect(a.totals.uniquePurchasers).not.toBe(sumDaily);
  });
  it("reach % uses the fixed eligible base", () => {
    expect(a.totals.reachPct).toBeCloseTo(4 / BASE, 10);
  });
});

describe("K3 / K5 split + dedup overlap", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("splits uniques per campaign with no overlap here", () => {
    expect(a.totals.k3.uniquePurchasers).toBe(3); // A,B,C
    expect(a.totals.k5.uniquePurchasers).toBe(1); // D
    expect(a.totals.overlap).toBe(0);
    expect(a.totals.combinedK3K5Reach).toBe(4);
  });
});

describe("daily progression", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("orders days and computes day-over-day change", () => {
    expect(a.days.map((d) => d.dateLabel)).toEqual(["18 Nov", "19 Nov", "20 Nov", "21 Nov", "22 Nov"]);
    const d21 = a.days.find((d) => d.dateLabel === "21 Nov")!;
    expect(d21.combinedUniques).toBe(1);
    expect(d21.dodChange).toBe(-2); // 3 -> 1
    expect(d21.dipped).toBe(true);
  });
  it("daily engagement % differs conceptually from total reach %", () => {
    const d20 = a.days.find((d) => d.dateLabel === "20 Nov")!;
    expect(d20.dailyEngagementPct).toBeCloseTo(3 / BASE, 10);
    expect(a.totals.reachPct).toBeCloseTo(4 / BASE, 10);
    expect(d20.dailyEngagementPct).not.toBe(a.totals.reachPct);
  });
});

describe("max consecutive streak distribution", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("buckets customers by their longest run with cumulative %", () => {
    const c = a.distribution.combined;
    expect(c.totalCustomers).toBe(4);
    const by = Object.fromEntries(c.buckets.map((b) => [b.label, b.customers]));
    expect(by["Day 1"]).toBe(2); // B, C
    expect(by["Day 2"]).toBe(1); // D
    expect(by["Day 3"]).toBe(1); // A
    const day1 = c.buckets.find((b) => b.label === "Day 1")!;
    expect(day1.cumulativePct).toBeCloseTo(1, 10); // 100% reached >= Day 1
    const day2 = c.buckets.find((b) => b.label === "Day 2")!;
    expect(day2.cumulativePct).toBeCloseTo(2 / 4, 10); // A + D
  });
});

describe("streak behaviour", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("classifies single-day, gap, and no-gap correctly", () => {
    const b = a.behaviour;
    expect(b.totalUnique).toBe(4);
    expect(b.singleDayOnly).toBe(1); // C
    expect(b.multiDay).toBe(3); // A,B,D
    expect(b.noGapAll).toBe(3); // A,C,D (C single-day counts as no-gap)
    expect(b.noGapMultiOnly).toBe(2); // A,D
    expect(b.gap).toBe(1); // B
  });
});

describe("day-1 cohort funnel", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("K3 funnel is monotonic and anchored to 20 Nov", () => {
    const f = a.funnels.K3;
    expect(f.anchorLabel).toBe("20 Nov");
    expect(f.anchorPresent).toBe(true);
    expect(f.cohortSize).toBe(3); // A,B,C bought on day 1
    const cust = f.steps.map((s) => s.customers);
    expect(cust).toEqual([3, 1, 1]); // only A survives to day 2/3
    for (let i = 1; i < cust.length; i++) expect(cust[i]).toBeLessThanOrEqual(cust[i - 1]);
  });
  it("K5 funnel anchors to 18 Nov", () => {
    const f = a.funnels.K5;
    expect(f.anchorLabel).toBe("18 Nov");
    expect(f.cohortSize).toBe(1); // D
    expect(f.steps[0].customers).toBe(1);
    expect(f.steps[1].customers).toBe(1); // D present 18 & 19
  });
});

describe("bonus & errors separation", () => {
  const a = computeAnalytics(fixture(), { base: BASE });
  it("bonus counts come only from SUCCESS", () => {
    expect(a.bonus.totalSuccess).toBe(8);
    expect(a.bonus.byBonus.reduce((s, b) => s + b.count, 0)).toBe(8);
  });
  it("errors come only from FAILED and do not leak into purchases", () => {
    expect(a.errors.totalFailed).toBe(1);
    expect(a.errors.byError[0].name).toBe("Insufficient balance");
    expect(a.errors.byCampaign.K3).toBe(1);
  });
});

describe("merge dedup + chronological order", () => {
  it("appends new rows, skips duplicates, keeps ascending order", () => {
    const first = [
      rec("A", "2026-11-22T10:00:00+1000", "K3"),
      rec("A", "2026-11-20T10:00:00+1000", "K3"),
    ];
    const m1 = mergeRecords([], first);
    expect(m1.added).toBe(2);
    expect(m1.records.map((r) => r.dateLabel)).toEqual(["20 Nov", "22 Nov"]);

    // Re-upload the same two rows + one new December row
    const second = [
      rec("A", "2026-11-20T10:00:00+1000", "K3"), // dup
      rec("A", "2026-11-22T10:00:00+1000", "K3"), // dup
      rec("B", "2026-12-02T10:00:00+1000", "K3"), // new, slots after Nov
    ];
    const m2 = mergeRecords(m1.records, second);
    expect(m2.added).toBe(1);
    expect(m2.duplicates).toBe(2);
    expect(m2.records.map((r) => r.dateLabel)).toEqual(["20 Nov", "22 Nov", "2 Dec"]);
  });
});

describe("empty dataset", () => {
  it("returns a safe empty analytics object", () => {
    const a = computeAnalytics([], { base: BASE });
    expect(a.empty).toBe(true);
    expect(a.totals.records).toBe(0);
    expect(a.days).toHaveLength(0);
  });
});
