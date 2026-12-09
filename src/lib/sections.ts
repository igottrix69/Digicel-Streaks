export type SectionId =
  | "upload"
  | "overview"
  | "daily"
  | "streak-distribution"
  | "campaign"
  | "engagement"
  | "behaviour"
  | "funnel"
  | "bonus"
  | "errors"
  | "raw"
  | "security";

export interface SectionDef {
  id: SectionId;
  label: string;
  /** lucide-react icon name */
  icon: string;
  caption: string;
  group: "action" | "analysis" | "data";
}

export const SECTIONS: SectionDef[] = [
  {
    id: "upload",
    label: "Upload File",
    icon: "Upload",
    caption: "Add a streak-campaign export; it merges into the master dataset.",
    group: "action",
  },
  {
    id: "overview",
    label: "Overview",
    icon: "LayoutDashboard",
    caption: "The campaign at a glance — every headline number, rolled up.",
    group: "analysis",
  },
  {
    id: "daily",
    label: "Daily Progression",
    icon: "TrendingUp",
    caption: "Unique purchasers per day for K3 and K5, with day-over-day change.",
    group: "analysis",
  },
  {
    id: "streak-distribution",
    label: "Max Consecutive Streak",
    icon: "BarChart3",
    caption: "How far customers got — the natural decay from Day 1 onward.",
    group: "analysis",
  },
  {
    id: "campaign",
    label: "Campaign Breakdown",
    icon: "GitCompareArrows",
    caption: "K3 (Variant 4) vs K5 (Variant 2), side by side.",
    group: "analysis",
  },
  {
    id: "engagement",
    label: "Engagement & Reach",
    icon: "Gauge",
    caption: "Daily engagement % against the 7–10% band, plus total reach %.",
    group: "analysis",
  },
  {
    id: "behaviour",
    label: "Streak Behaviour",
    icon: "Activity",
    caption: "Single-day, no-gap and gap buyers by their exact definitions.",
    group: "analysis",
  },
  {
    id: "funnel",
    label: "Day-1 Cohort Funnel",
    icon: "Filter",
    caption: "Retention of the opening-day cohort through each consecutive day.",
    group: "analysis",
  },
  {
    id: "bonus",
    label: "Bonus / Reward Delivery",
    icon: "Gift",
    caption: "Which bonuses were delivered, by type and by streak day.",
    group: "analysis",
  },
  {
    id: "errors",
    label: "Errors & Failures",
    icon: "TriangleAlert",
    caption: "Failed deliveries by reason, day and campaign — kept out of purchases.",
    group: "analysis",
  },
  {
    id: "raw",
    label: "Raw Data",
    icon: "Table2",
    caption: "The merged master table — search, filter, export or clear.",
    group: "data",
  },
  {
    id: "security",
    label: "Security Log",
    icon: "ShieldAlert",
    caption: "Failed PIN attempts, timestamped in Port Moresby time (UTC+10).",
    group: "data",
  },
];

export const SECTION_MAP: Record<SectionId, SectionDef> = Object.fromEntries(
  SECTIONS.map((s) => [s.id, s]),
) as Record<SectionId, SectionDef>;
