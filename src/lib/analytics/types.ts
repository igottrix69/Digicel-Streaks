export type Campaign = "K3" | "K5" | "Other";
export type Status = "SUCCESS" | "FAILED";
export type Scope = "combined" | "K3" | "K5";

/**
 * A single parsed + derived campaign event.
 *
 * This is a FLAT record (no nested `raw` object). At scale (hundreds of
 * thousands of rows) a per-row `raw` map roughly triples memory and is the main
 * thing that pushed the browser tab over its limit, so we keep only the columns
 * the dashboard actually uses — the analytically-meaningful ones plus the
 * identifiers shown in the Raw Data table. Records live in IndexedDB (disk), not
 * all in memory at once.
 */
export interface StreakRecord {
  /** Robust de-duplication key (eventID, else deliveryRequestID+eventDatetime+msisdn). */
  key: string;
  eventDatetime: string;
  /** Epoch ms of the event, or NaN when unparseable. */
  ts: number;
  /** PNG-local day number (days since epoch at +10); used for ordering & gap maths. */
  dayIndex: number;
  /** PNG-local date key 'YYYY-MM-DD'. */
  dateKey: string;
  /** 'D Mmm' display label, e.g. '20 Nov'. */
  dateLabel: string;
  campaign: Campaign;
  status: Status;
  msisdn: string;
  customerID: string;
  /** 'Day N' parsed from origin, else 'Unknown'. */
  streakDay: string;
  streakDayNum: number | null;
  /** deliverableName. */
  bonusType: string;
  /** returnCodeDescription (relevant for FAILED). */
  errorType: string;
  featureName: string;
  deliverableName: string;
  returnCode: string;
  /** Original identifier columns kept for the Raw Data table + export. */
  eventID: string;
  deliveryRequestID: string;
  origin: string;
}

export interface DateRange {
  startKey: string;
  endKey: string;
  startLabel: string;
  endLabel: string;
  /** Number of distinct calendar days spanned (inclusive). */
  days: number;
}

export interface CampaignTotals {
  campaign: Campaign;
  records: number;
  success: number;
  failed: number;
  successRate: number; // 0..1
  uniquePurchasers: number;
  reachPct: number; // 0..1
}

export interface Totals {
  records: number;
  success: number;
  failed: number;
  successRate: number;
  uniquePurchasers: number; // distinct SUCCESS msisdn (all campaigns)
  reachPct: number;
  k3: CampaignTotals;
  k5: CampaignTotals;
  other: CampaignTotals;
  /** distinct SUCCESS msisdn across K3 ∪ K5 (deduped). */
  combinedK3K5Reach: number;
  combinedK3K5ReachPct: number;
  /** msisdn present in BOTH K3 and K5 success sets. */
  overlap: number;
  dateRange: DateRange | null;
}

export interface DayRow {
  dateKey: string;
  dateLabel: string;
  dayIndex: number;
  records: number;
  success: number;
  failed: number;
  k3Uniques: number;
  k5Uniques: number;
  combinedUniques: number;
  k3Success: number;
  k5Success: number;
  dodChange: number | null; // combinedUniques vs previous day
  dodPct: number | null;
  dailyEngagementPct: number; // combinedUniques / base
  runningReachPct: number; // cumulative distinct msisdn / base
  dipped: boolean; // combined uniques fell vs previous day
}

export interface StreakBucket {
  bucket: number; // 1..6 (6 == "6+")
  label: string; // 'Day 1' .. 'Day 6+'
  customers: number;
  pctOfTotal: number; // 0..1
  cumulativePct: number; // share with max streak >= this length
}

export interface StreakDistribution {
  scope: Scope;
  totalCustomers: number;
  buckets: StreakBucket[];
}

export interface StreakBehaviour {
  totalUnique: number;
  singleDayOnly: number;
  multiDay: number;
  noGapAll: number; // includes single-day buyers
  noGapMultiOnly: number;
  gap: number;
}

export interface FunnelStep {
  day: number; // 1-based consecutive day from anchor
  label: string;
  customers: number;
  pctOfCohort: number; // 0..1
}

export interface CohortFunnel {
  campaign: "K3" | "K5";
  anchorLabel: string;
  anchorPresent: boolean;
  cohortSize: number;
  steps: FunnelStep[];
  partial: boolean;
  note: string;
}

export interface NamedCount {
  name: string;
  count: number;
  pct: number; // 0..1 of relevant denominator
}

export interface BonusAnalysis {
  totalSuccess: number;
  byBonus: NamedCount[];
  byStreakDay: NamedCount[];
  /** dateKey -> bonusName -> count (for day drill-down). */
  byDay: Record<string, Record<string, number>>;
}

export interface ErrorDayRow {
  dateKey: string;
  dateLabel: string;
  failed: number;
  k3: number;
  k5: number;
  other: number;
}

export interface ErrorAnalysis {
  totalFailed: number;
  byError: NamedCount[];
  byCampaign: { K3: number; K5: number; Other: number };
  byDay: ErrorDayRow[];
  /** dateKey -> errorType -> count (for day drill-down). */
  dayByError: Record<string, Record<string, number>>;
}

export interface Analytics {
  base: number;
  totals: Totals;
  days: DayRow[];
  distribution: Record<Scope, StreakDistribution>;
  behaviour: StreakBehaviour;
  funnels: { K3: CohortFunnel; K5: CohortFunnel };
  bonus: BonusAnalysis;
  errors: ErrorAnalysis;
  campaignDay: { K3: number | null; K5: number | null };
  /** True when there are zero records. */
  empty: boolean;
}
