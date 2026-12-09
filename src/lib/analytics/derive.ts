import {
  CAMPAIGN_ANCHORS,
  CAMPAIGN_TOKENS,
  MONTHS,
  PNG_OFFSET_MINUTES,
  RAW_COLUMNS,
  REQUIRED_COLUMNS,
} from "./constants";
import type { Campaign, Status, StreakRecord } from "./types";

const DAY_MS = 86_400_000;
const OFFSET_MS = PNG_OFFSET_MINUTES * 60_000;

/** lowercased canonical column name -> canonical spelling */
const CANONICAL_BY_LOWER = new Map(RAW_COLUMNS.map((c) => [c.toLowerCase(), c]));

/**
 * Map a raw header cell to its canonical column name. Tolerates surrounding
 * whitespace, a leading UTF-8 BOM, and any capitalisation; unknown headers are
 * returned trimmed/unchanged. This is what lets real-world exports upload even
 * if a header is "MSISDN", " eventDatetime", or carries a BOM.
 */
export function canonicalHeader(h: string): string {
  const cleaned = String(h ?? "")
    .replace(/^﻿/, "")
    .trim();
  return CANONICAL_BY_LOWER.get(cleaned.toLowerCase()) ?? cleaned;
}

export function canonicalizeHeaders(headers: string[]): string[] {
  return headers.map(canonicalHeader);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** PNG-local calendar parts for an instant (UTC+10, no DST). */
export function pngParts(ts: number): { y: number; m: number; d: number } {
  const shifted = new Date(ts + OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth(),
    d: shifted.getUTCDate(),
  };
}

/** PNG-local day number (integer, days since epoch). */
export function pngDayIndex(ts: number): number {
  return Math.floor((ts + OFFSET_MS) / DAY_MS);
}

export function dayIndexToKey(dayIndex: number): string {
  const { y, m, d } = pngParts(dayIndex * DAY_MS - OFFSET_MS + DAY_MS / 2);
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}

export function dayIndexToLabel(dayIndex: number): string {
  const { m, d } = pngParts(dayIndex * DAY_MS - OFFSET_MS + DAY_MS / 2);
  return `${d} ${MONTHS[m]}`;
}

/** Anchor day index for a campaign, computed in the dataset's calendar year. */
export function anchorDayIndex(campaign: "K3" | "K5", year: number): number {
  const a = CAMPAIGN_ANCHORS[campaign];
  // Midday UTC to avoid any edge rounding, then convert to PNG day index.
  const ts = Date.UTC(year, a.month, a.day, 12, 0, 0) - OFFSET_MS;
  return pngDayIndex(ts);
}

export function deriveCampaign(featureName: string): Campaign {
  const f = (featureName || "").trim().toLowerCase();
  if (!f) return "Other";
  // Canonical: the export puts the campaign code directly in featureName ("K3"/"K5").
  if (f === "k3" || /\bk3\b/.test(f)) return "K3";
  if (f === "k5" || /\bk5\b/.test(f)) return "K5";
  // Back-compat: older CVM exports labelled campaigns by variant.
  if (f.includes(CAMPAIGN_TOKENS.K3)) return "K3"; // "variant 4"
  if (f.includes(CAMPAIGN_TOKENS.K5)) return "K5"; // "variant 2"
  return "Other";
}

export function deriveStatus(deliveryStatus: string): Status {
  const s = (deliveryStatus || "").trim().toLowerCase();
  return s === "delivered" ? "SUCCESS" : "FAILED";
}

export function deriveStreakDay(origin: string): {
  streakDay: string;
  streakDayNum: number | null;
} {
  const m = (origin || "").match(/day\s*0*(\d+)/i);
  if (m) {
    const n = Number(m[1]);
    return { streakDay: `Day ${n}`, streakDayNum: n };
  }
  return { streakDay: "Unknown", streakDayNum: null };
}

function clean(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

/**
 * Build the de-dup key for a raw row.
 *
 * IMPORTANT: a single purchase EVENT (one `eventID`) can emit several reward rows
 * — e.g. a voice bonus and a data bonus delivered together share the same eventID,
 * deliveryRequestID, timestamp and MSISDN. So eventID is NOT unique per row, and
 * keying on it alone would silently drop ~half the data as "duplicates". The truly
 * unique unit is (delivery request, moment, customer, deliverable); we key on all
 * of those plus eventID, so genuinely distinct rewards are kept while re-uploading
 * the same file still de-duplicates exactly.
 */
export function rowKey(raw: Record<string, string>): string {
  const deliverable = clean(raw.deliverableID) || clean(raw.deliverableName);
  return [
    clean(raw.deliveryRequestID),
    clean(raw.eventDatetime),
    clean(raw.msisdn),
    deliverable,
    clean(raw.eventID),
  ].join("|");
}

export interface DeriveResult {
  record: StreakRecord | null;
  dropReason?: string;
}

/**
 * Normalize + derive one raw row into a StreakRecord.
 * Returns a dropReason instead of a record when the row can't be placed in time.
 */
export function deriveRow(rawIn: Record<string, unknown>): DeriveResult {
  const raw: Record<string, string> = {};
  for (const k of Object.keys(rawIn)) raw[k] = clean(rawIn[k]);

  const msisdn = raw.msisdn;
  if (!msisdn) return { record: null, dropReason: "missing msisdn" };

  const eventDatetime = raw.eventDatetime;
  if (!eventDatetime) return { record: null, dropReason: "missing eventDatetime" };

  const ts = Date.parse(eventDatetime);
  if (Number.isNaN(ts)) {
    return { record: null, dropReason: "unparseable eventDatetime" };
  }

  const dayIndex = pngDayIndex(ts);
  const campaign = deriveCampaign(raw.featureName);
  const status = deriveStatus(raw.deliveryStatus);
  const { streakDay, streakDayNum } = deriveStreakDay(raw.origin);

  const record: StreakRecord = {
    key: rowKey(raw),
    eventDatetime,
    ts,
    dayIndex,
    dateKey: dayIndexToKey(dayIndex),
    dateLabel: dayIndexToLabel(dayIndex),
    campaign,
    status,
    msisdn,
    customerID: raw.customerID || "",
    streakDay,
    streakDayNum,
    bonusType: raw.deliverableName || "Unknown",
    errorType: raw.returnCodeDescription || "Unknown",
    featureName: raw.featureName || "",
    deliverableName: raw.deliverableName || "",
    returnCode: raw.returnCode || "",
    eventID: raw.eventID || "",
    deliveryRequestID: raw.deliveryRequestID || "",
    origin: raw.origin || "",
  };
  return { record };
}

/**
 * Validate that a header row carries the columns we need to derive everything.
 * Matching is tolerant: case-insensitive, trimmed, BOM-stripped.
 */
export function validateColumns(headers: string[]): {
  ok: boolean;
  missing: string[];
} {
  const present = new Set(headers.map((h) => canonicalHeader(h)));
  const missing = REQUIRED_COLUMNS.filter((c) => !present.has(c));
  return { ok: missing.length === 0, missing };
}
