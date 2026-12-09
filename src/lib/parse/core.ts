import { canonicalHeader, deriveRow, validateColumns } from "@/lib/analytics/derive";
import { REQUIRED_COLUMNS } from "@/lib/analytics/constants";
import type { StreakRecord } from "@/lib/analytics/types";

export interface RawParse {
  headers: string[];
  rawRows: Record<string, string>[];
}

/** Read a file into header + raw-row objects. CSV/TXT via PapaParse, XLS/XLSX via SheetJS. */
export async function readRawRows(file: File): Promise<RawParse> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const Papa = (await import("papaparse")).default;
    const text = await file.text();
    const res = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: "greedy",
      // Canonicalise headers (case/space/BOM-tolerant) so row keys are consistent.
      transformHeader: (h) => canonicalHeader(h),
    });
    return { headers: res.meta.fields ?? [], rawRows: res.data };
  }

  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  // Find the header row: the first row (within the first 15) that carries the
  // required columns. This tolerates a title/blank row above the real headers.
  let headerIdx = 0;
  const limit = Math.min(aoa.length, 15);
  for (let i = 0; i < limit; i++) {
    const cells = ((aoa[i] as unknown[]) ?? []).map((c) => canonicalHeader(String(c ?? "")));
    const present = new Set(cells);
    if (REQUIRED_COLUMNS.every((rc) => present.has(rc))) {
      headerIdx = i;
      break;
    }
  }

  const headers = ((aoa[headerIdx] as unknown[]) ?? []).map((h) => canonicalHeader(String(h ?? "")));
  const rawRows: Record<string, string>[] = [];
  for (let i = headerIdx + 1; i < aoa.length; i++) {
    const row = (aoa[i] as unknown[]) ?? [];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const v = row[c];
      obj[headers[c]] = v == null ? "" : String(v);
    }
    rawRows.push(obj);
  }
  return { headers, rawRows };
}

export interface DeriveSummary {
  records: StreakRecord[];
  parsed: number;
  dropped: number;
  dropReasons: Record<string, number>;
  campaigns: string[];
}

export type DeriveOutcome = DeriveSummary | { error: string };

export function deriveAll(
  rawRows: Record<string, string>[],
  headers: string[],
  onProgress?: (pct: number, rows: number) => void,
): DeriveOutcome {
  const val = validateColumns(headers);
  if (!val.ok) {
    return {
      error: `File is missing required columns: ${val.missing.join(", ")}. Expected a streak-campaign export (21 or 23 columns).`,
    };
  }

  const records: StreakRecord[] = [];
  const dropReasons: Record<string, number> = {};
  let dropped = 0;
  const campaigns = new Set<string>();
  const total = rawRows.length;

  for (let i = 0; i < total; i++) {
    const { record, dropReason } = deriveRow(rawRows[i]);
    if (record) {
      records.push(record);
      campaigns.add(record.campaign);
    } else {
      dropped += 1;
      const key = dropReason || "unknown";
      dropReasons[key] = (dropReasons[key] || 0) + 1;
    }
    if (onProgress && (i & 4095) === 0) onProgress(total ? i / total : 1, i);
  }
  onProgress?.(1, total);

  return { records, parsed: total, dropped, dropReasons, campaigns: [...campaigns] };
}
