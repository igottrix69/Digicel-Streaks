/*
 * Streaming .xlsx row reader. Emits the header once, then one plain object per
 * data row, keyed by canonical column name. The giant worksheet is decompressed
 * and parsed in chunks so memory stays bounded even for ~750k-row exports.
 *
 * It resolves the shared-string table (fully loaded — it is small) and reads
 * numeric cells straight from the XML `<v>` text, which keeps long MSISDNs exact
 * (no float rounding).
 */

import { canonicalHeader } from "@/lib/analytics/derive";
import { REQUIRED_COLUMNS } from "@/lib/analytics/constants";
import { readZipEntries, readEntryText, streamEntryText, type ZipEntry } from "./zip";

/** Choose the first worksheet: sheet1.xml, else the lowest-numbered sheet. */
function pickWorksheet(entries: Map<string, ZipEntry>): ZipEntry | null {
  const exact = entries.get("xl/worksheets/sheet1.xml");
  if (exact) return exact;
  const sheets: { n: number; e: ZipEntry }[] = [];
  for (const [name, e] of entries) {
    const m = /^xl\/worksheets\/sheet(\d+)\.xml$/.exec(name);
    if (m) sheets.push({ n: Number(m[1]), e });
  }
  if (sheets.length === 0) {
    for (const [name, e] of entries) {
      if (/^xl\/worksheets\/.*\.xml$/.test(name)) return e;
    }
    return null;
  }
  sheets.sort((a, b) => a.n - b.n);
  return sheets[0].e;
}

export interface XlsxStreamHandlers {
  /** Called once with canonical header names. */
  onHeader: (headers: string[]) => void;
  /** Called per data row (object keyed by canonical header). */
  onRow: (row: Record<string, string>) => void;
  /** Awaited at chunk boundaries — drain buffered rows here (backpressure). */
  onFlush?: () => void | Promise<void>;
  /** 0..1 progress + number of data rows emitted so far. */
  onProgress?: (pct: number, rows: number) => void;
}

const HEADER_SCAN_LIMIT = 15;

export async function streamXlsx(file: File, h: XlsxStreamHandlers): Promise<void> {
  const zip = new Uint8Array(await file.arrayBuffer());
  const entries = readZipEntries(zip);

  const ssEntry = entries.get("xl/sharedStrings.xml");
  const ss = ssEntry ? parseSharedStrings(readEntryText(zip, ssEntry)) : [];

  const sheet = pickWorksheet(entries);
  if (!sheet) throw new Error("No worksheet found inside the .xlsx file.");

  // ---- row/cell parsing state ----
  let buf = "";
  let headerCells: string[] | null = null;
  let firstRowCanon: string[] | null = null;
  let preHeaderRows = 0;
  let rowsEmitted = 0;

  const handleRow = (cells: string[]): void => {
    if (!headerCells) {
      preHeaderRows += 1;
      const canon = cells.map((c) => canonicalHeader(c));
      if (!firstRowCanon) firstRowCanon = canon;
      const present = new Set(canon);
      if (REQUIRED_COLUMNS.every((rc) => present.has(rc))) {
        headerCells = canon;
        h.onHeader(headerCells);
        return;
      }
      if (preHeaderRows >= HEADER_SCAN_LIMIT) {
        // Give up scanning for a header row; use the first row (downstream
        // validation then reports exactly which columns are missing).
        headerCells = firstRowCanon;
        h.onHeader(headerCells);
      }
      return; // skip title/banner rows above the header
    }
    const obj: Record<string, string> = {};
    for (let c = 0; c < headerCells.length; c++) obj[headerCells[c]] = cells[c] ?? "";
    rowsEmitted += 1;
    h.onRow(obj);
  };

  const drainBuffer = (final: boolean): void => {
    while (true) {
      const open = buf.indexOf("<row");
      if (open < 0) {
        // keep a small tail in case a tag straddles chunks
        buf = final ? "" : buf.slice(Math.max(0, buf.length - 5));
        return;
      }
      const gt = buf.indexOf(">", open);
      if (gt < 0) {
        buf = buf.slice(open);
        return;
      }
      if (buf[gt - 1] === "/") {
        handleRow([]); // self-closing (empty) row
        buf = buf.slice(gt + 1);
        continue;
      }
      const close = buf.indexOf("</row>", gt);
      if (close < 0) {
        buf = buf.slice(open);
        return;
      }
      handleRow(parseCells(buf.slice(gt + 1, close), ss));
      buf = buf.slice(close + 6);
    }
  };

  await streamEntryText(
    zip,
    sheet,
    (text) => {
      buf += text;
      drainBuffer(false);
    },
    {
      onFlush: h.onFlush,
      onProgress: (done, total) => h.onProgress?.(total ? done / total : 1, rowsEmitted),
    },
  );
  drainBuffer(true);
  h.onProgress?.(1, rowsEmitted);
}

// ---------------- parsing helpers ----------------

const CELL_RE = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
const R_ATTR = /\br="([A-Z]+)/;
const T_ATTR = /\bt="([a-z]+)"/;
const V_RE = /<v>([\s\S]*?)<\/v>/;
const IS_T_RE = /<t[^>]*>([\s\S]*?)<\/t>/;

/** Column letters (A, B, ... AA) -> 0-based index. */
function colIndex(ref: string): number {
  let c = 0;
  for (let i = 0; i < ref.length; i++) {
    const ch = ref.charCodeAt(i);
    if (ch < 65 || ch > 90) break;
    c = c * 26 + (ch - 64);
  }
  return c - 1;
}

/** Parse the cells of one row's inner XML into a sparse-filled array of strings. */
function parseCells(xml: string, ss: string[]): string[] {
  const cells: string[] = [];
  CELL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CELL_RE.exec(xml))) {
    const attrs = m[1];
    const inner = m[2] ?? "";
    const rm = R_ATTR.exec(attrs);
    if (!rm) continue;
    const ci = colIndex(rm[1]);
    if (ci < 0) continue;
    const tm = T_ATTR.exec(attrs);
    const t = tm ? tm[1] : null;
    let val = "";
    if (t === "s") {
      const vm = V_RE.exec(inner);
      const idx = vm ? Number(vm[1]) : 0;
      val = ss[idx] ?? "";
    } else if (t === "inlineStr") {
      const im = IS_T_RE.exec(inner);
      val = im ? unescapeXml(im[1]) : "";
    } else {
      const vm = V_RE.exec(inner);
      val = vm ? unescapeXml(vm[1]) : "";
    }
    cells[ci] = val;
  }
  return cells;
}

/** Parse sharedStrings.xml into an ordered array (handles rich-text runs). */
function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  const siRe = /<si>([\s\S]*?)<\/si>/g;
  const tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml))) {
    const inner = m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ""); // drop phonetic guides
    let s = "";
    let tm: RegExpExecArray | null;
    tRe.lastIndex = 0;
    while ((tm = tRe.exec(inner))) s += tm[1];
    out.push(unescapeXml(s));
  }
  return out;
}

function unescapeXml(s: string): string {
  if (s.indexOf("&") < 0) return s;
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&amp;/g, "&");
}
