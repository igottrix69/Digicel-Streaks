import { RAW_COLUMNS } from "@/lib/analytics/constants";
import type { StreakRecord } from "@/lib/analytics/types";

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

const EXPORT_HEADERS = [
  ...RAW_COLUMNS,
  "Derived_Date",
  "Derived_Campaign",
  "Derived_Status",
];

function toExportRow(r: StreakRecord): Record<string, string> {
  const o: Record<string, string> = {};
  for (const c of RAW_COLUMNS) o[c] = r.raw[c] ?? "";
  o.Derived_Date = r.dateLabel;
  o.Derived_Campaign = r.campaign;
  o.Derived_Status = r.status;
  return o;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export async function exportRecords(
  records: StreakRecord[],
  format: "csv" | "xlsx",
): Promise<void> {
  const rows = records.map(toExportRow);
  if (format === "csv") {
    const Papa = (await import("papaparse")).default;
    const csv = Papa.unparse({
      fields: EXPORT_HEADERS,
      data: rows.map((row) => EXPORT_HEADERS.map((h) => row[h] ?? "")),
    });
    triggerDownload(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
      `digicel-streaks-${stamp()}.csv`,
    );
    return;
  }
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(rows, { header: EXPORT_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Streaks");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  triggerDownload(
    new Blob([out], { type: "application/octet-stream" }),
    `digicel-streaks-${stamp()}.xlsx`,
  );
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
