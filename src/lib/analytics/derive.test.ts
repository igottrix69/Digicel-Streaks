import { describe, expect, it } from "vitest";
import {
  canonicalHeader,
  deriveRow,
  deriveCampaign,
  deriveStatus,
  deriveStreakDay,
  rowKey,
  validateColumns,
} from "./derive";

function raw(over: Record<string, string> = {}): Record<string, string> {
  return {
    featureName: "Streak Variant 4 Reward",
    msisdn: "67500000001",
    customerID: "C1",
    eventDatetime: "2026-11-20T10:00:00+1000",
    deliveryStatus: "Delivered",
    origin: "Day 1",
    deliverableName: "Bonus A",
    returnCodeDescription: "",
    returnCode: "0",
    deliveryRequestID: "DR1",
    eventID: "EV1",
    ...over,
  };
}

describe("campaign derivation", () => {
  it("maps a direct K3/K5 featureName (the canonical export format)", () => {
    expect(deriveCampaign("K3")).toBe("K3");
    expect(deriveCampaign("k5")).toBe("K5");
    expect(deriveCampaign(" K3 ")).toBe("K3");
    expect(deriveCampaign("K3 Streak")).toBe("K3");
  });
  it("still maps legacy Variant 4 -> K3, Variant 2 -> K5, else Other", () => {
    expect(deriveCampaign("foo Variant 4 bar")).toBe("K3");
    expect(deriveCampaign("foo VARIANT 2 bar")).toBe("K5");
    expect(deriveCampaign("Variant 9")).toBe("Other");
    expect(deriveCampaign("")).toBe("Other");
  });
});

describe("status derivation", () => {
  it("only Delivered is SUCCESS; everything else FAILED; case/space normalised", () => {
    expect(deriveStatus("Delivered")).toBe("SUCCESS");
    expect(deriveStatus("  delivered ")).toBe("SUCCESS");
    expect(deriveStatus("Failed")).toBe("FAILED");
    expect(deriveStatus("Rejected")).toBe("FAILED");
    expect(deriveStatus("")).toBe("FAILED");
  });
});

describe("streak day parsing", () => {
  it("parses 'Day N' from origin, else Unknown", () => {
    expect(deriveStreakDay("Day 3")).toEqual({ streakDay: "Day 3", streakDayNum: 3 });
    expect(deriveStreakDay("STREAK day 07")).toEqual({ streakDay: "Day 7", streakDayNum: 7 });
    expect(deriveStreakDay("n/a")).toEqual({ streakDay: "Unknown", streakDayNum: null });
  });
});

describe("PNG day bucketing (UTC+10)", () => {
  it("keeps late-evening +1000 events on the same calendar day", () => {
    const r = deriveRow(raw({ eventDatetime: "2026-11-20T23:30:00+1000" })).record!;
    expect(r.dateLabel).toBe("20 Nov");
  });
  it("rolls a late UTC event into the next PNG day", () => {
    const r = deriveRow(raw({ eventDatetime: "2026-11-20T23:30:00+0000" })).record!;
    expect(r.dateLabel).toBe("21 Nov");
  });
});

describe("row drops", () => {
  it("drops rows without msisdn / datetime / parseable datetime", () => {
    expect(deriveRow(raw({ msisdn: "" })).dropReason).toMatch(/msisdn/);
    expect(deriveRow(raw({ eventDatetime: "" })).dropReason).toMatch(/eventDatetime/);
    expect(deriveRow(raw({ eventDatetime: "not-a-date" })).dropReason).toMatch(/unparseable/);
  });
});

describe("dedup key", () => {
  it("keeps two reward rows of the SAME purchase event distinct", () => {
    // One eventID emits a voice bonus AND a data bonus — they must NOT collapse.
    const voice = rowKey(
      raw({ eventID: "EV1", deliveryRequestID: "DR1", deliverableID: "D_VOICE", deliverableName: "BONUS_100mins" }),
    );
    const data = rowKey(
      raw({ eventID: "EV1", deliveryRequestID: "DR1", deliverableID: "D_DATA", deliverableName: "BONUS_700MB" }),
    );
    expect(voice).not.toBe(data);
  });
  it("collapses an identical re-uploaded row to one key", () => {
    const a = rowKey(raw({ eventID: "EV1", deliveryRequestID: "DR1", deliverableID: "D_DATA" }));
    const b = rowKey(raw({ eventID: "EV1", deliveryRequestID: "DR1", deliverableID: "D_DATA" }));
    expect(a).toBe(b);
  });
  it("falls back to deliverableName when deliverableID is absent", () => {
    const k = rowKey(raw({ eventID: "", deliveryRequestID: "DR9", deliverableName: "Bonus A" }));
    expect(k).toBe("DR9|2026-11-20T10:00:00+1000|67500000001|Bonus A|");
  });
});

describe("column validation", () => {
  it("accepts a 21-col header and flags missing required cols", () => {
    expect(validateColumns(["featureName", "msisdn", "eventDatetime", "deliveryStatus"]).ok).toBe(true);
    const bad = validateColumns(["msisdn", "eventDatetime"]);
    expect(bad.ok).toBe(false);
    expect(bad.missing).toContain("featureName");
    expect(bad.missing).toContain("deliveryStatus");
  });

  it("accepts the exact 23-column Excel header the campaign exports", () => {
    const header = [
      "moduleID", "featureID", "deliverableID", "deliverableQty", "moduleName",
      "featureName", "deliverableName", "customerID", "msisdn", "deliverableExpirationDate",
      "eventDatetime", "operation", "origin", "providerName", "returnCode",
      "returnCodeDescription", "returnCodeDetails", "deliveryRequestID", "originatingDeliveryRequestID",
      "eventID", "deliveryStatus", "Day", "Count",
    ];
    expect(validateColumns(header).ok).toBe(true);
  });

  it("tolerates case, surrounding spaces and a BOM in headers", () => {
    const messy = ["﻿MSISDN", " eventDatetime ", "FEATURENAME", "deliverystatus"];
    const res = validateColumns(messy);
    expect(res.ok).toBe(true);
    expect(res.missing).toHaveLength(0);
  });
});

describe("canonicalHeader", () => {
  it("maps known headers to their canonical spelling regardless of case/space/BOM", () => {
    expect(canonicalHeader("MSISDN")).toBe("msisdn");
    expect(canonicalHeader(" eventDatetime ")).toBe("eventDatetime");
    expect(canonicalHeader("﻿moduleID")).toBe("moduleID");
    expect(canonicalHeader("DELIVERYSTATUS")).toBe("deliveryStatus");
  });

  it("passes unknown headers through, only trimmed", () => {
    expect(canonicalHeader("  Some Extra Column  ")).toBe("Some Extra Column");
  });
});
