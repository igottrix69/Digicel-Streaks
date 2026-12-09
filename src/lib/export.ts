import type { StreakRecord } from "@/lib/analytics/types";
import { streamRecordsByTime } from "@/lib/db/idb";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Columns written on export: the derived view plus the kept source identifiers. */
const EXPORT_COLUMNS: { header: string; get: (r: StreakRecord) => string }[] = [
  { header: "Date", get: (r) => r.dateLabel },
  { header: "eventDatetime", get: (r) => r.eventDatetime },
  { header: "Campaign", get: (r) => r.campaign },
  { header: "Status", get: (r) => r.status },
  { header: "msisdn", get: (r) => r.msisdn },
  { header: "customerID", get: (r) => r.customerID },
  { header: "featureName", get: (r) => r.featureName },
  { header: "deliverableName", get: (r) => r.deliverableName },
  { header: "StreakDay", get: (r) => r.streakDay },
  { header: "origin", get: (r) => r.origin },
  { header: "returnCode", get: (r) => r.returnCode },
  { header: "returnCodeDescription", get: (r) => r.errorType },
  { header: "eventID", get: (r) => r.eventID },
  { header: "deliveryRequestID", get: (r) => r.deliveryRequestID },
];

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function csvCell(v: string): string {
  if (v.includes(",") || v.includes('"') || v.includes("\n") || v.includes("\r")) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

/**
 * Export the entire stored master to CSV or XLSX by streaming records out of
 * IndexedDB (they are never all held in memory as an array by the app itself).
 * Returns the number of rows written.
 */
export async function exportAllRecords(format: "csv" | "xlsx"): Promise<number> {
  if (format === "csv") {
    const lines: string[] = [EXPORT_COLUMNS.map((c) => csvCell(c.header)).join(",")];
    let n = 0;
    await streamRecordsByTime((r) => {
      lines.push(EXPORT_COLUMNS.map((c) => csvCell(c.get(r))).join(","));
      n += 1;
    });
    triggerDownload(
      new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" }),
      `digicel-streaks-${stamp()}.csv`,
    );
    return n;
  }

  const XLSX = await import("xlsx");
  const aoa: string[][] = [EXPORT_COLUMNS.map((c) => c.header)];
  let n = 0;
  await streamRecordsByTime((r) => {
    aoa.push(EXPORT_COLUMNS.map((c) => c.get(r)));
    n += 1;
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Streaks");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  triggerDownload(
    new Blob([out], { type: "application/octet-stream" }),
    `digicel-streaks-${stamp()}.xlsx`,
  );
  return n;
}

export function exportSecurityLog(
  entries: { dateLabel: string; timeLabel: string; attemptNumber: number }[],
): void {
  const header = "Date (UTC+10),Time (UTC+10),Consecutive Attempt #\n";
  const body = entries
    .map((e) => `${e.dateLabel},${e.timeLabel},${e.attemptNumber}`)
    .join("\n");
  triggerDownload(
    new Blob([header + body], { type: "text/csv;charset=utf-8;" }),
    `digicel-streaks-security-log-${stamp()}.csv`,
  );
}
