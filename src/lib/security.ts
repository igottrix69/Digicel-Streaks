import { PNG_TZ } from "@/lib/analytics/constants";
import {
  addSecurityEntry,
  clearSecurityLog as dbClearSecurityLog,
  getSecurityLog as dbGetSecurityLog,
  type SecurityEntry,
} from "@/lib/db/idb";

export type { SecurityEntry };

/** Port Moresby (UTC+10) date + time labels for a given instant. */
export function pngLabels(ts: number): { dateLabel: string; timeLabel: string } {
  const d = new Date(ts);
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: PNG_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
  const timeLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: PNG_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
  return { dateLabel, timeLabel };
}

/** Record a failed PIN attempt in the Security Log (date/time in UTC+10). */
export async function logFailedPin(attemptNumber: number): Promise<void> {
  const ts = Date.now();
  const { dateLabel, timeLabel } = pngLabels(ts);
  await addSecurityEntry({ ts, dateLabel, timeLabel, attemptNumber });
}

export const loadSecurityLog = dbGetSecurityLog;
export const clearSecurityLog = dbClearSecurityLog;
