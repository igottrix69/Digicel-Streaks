/**
 * Fixed business constants for the Digicel Streaks campaign.
 * These are non-negotiable per the CVM brief — change with care.
 */

/** Full-rollout eligible base. Denominator for engagement / reach. */
export const ELIGIBLE_BASE = 1_820_000;

/** Port Moresby (UTC+10) — all day bucketing + the Security Log use this offset. */
export const PNG_TZ = "Pacific/Port_Moresby";
export const PNG_OFFSET_MINUTES = 600; // +10:00, no DST

/** Healthy daily-engagement band to shade on charts (fraction of base). */
export const ENGAGEMENT_TARGET = { min: 0.07, max: 0.1 } as const;

/**
 * Campaign Day-1 anchors (month is 0-indexed). The calendar year is taken
 * from the dataset at compute time so the anchor lands in the right year.
 */
export const CAMPAIGN_ANCHORS = {
  K5: { month: 10, day: 18, label: "18 Nov" }, // Variant 2
  K3: { month: 10, day: 20, label: "20 Nov" }, // Variant 4
} as const;

/** featureName → campaign mapping tokens. */
export const CAMPAIGN_TOKENS = {
  K3: "variant 4",
  K5: "variant 2",
} as const;

/** The PIN soft-gate value. NOTE: client-side only — see README / PinWall for the caveat. */
export const DASHBOARD_PIN = "5563";
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_COOLDOWN_MS = 30_000;

export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** Canonical raw column order (23-col superset; 21-col files omit the last two). */
export const RAW_COLUMNS = [
  "moduleID", "featureID", "deliverableID", "deliverableQty", "moduleName",
  "featureName", "deliverableName", "customerID", "msisdn", "deliverableExpirationDate",
  "eventDatetime", "operation", "origin", "providerName", "returnCode",
  "returnCodeDescription", "returnCodeDetails", "deliveryRequestID",
  "originatingDeliveryRequestID", "eventID", "deliveryStatus", "Day", "Count",
] as const;

/** Columns a valid file must contain for us to derive everything we need. */
export const REQUIRED_COLUMNS = [
  "featureName",
  "msisdn",
  "eventDatetime",
  "deliveryStatus",
] as const;
