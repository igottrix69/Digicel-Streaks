/*
 * Minimal, dependency-light ZIP reader for .xlsx files.
 *
 * Why not just hand the whole file to a generic reader? A streak-campaign master
 * export can be ~90 MB zipped but **~700 MB uncompressed** inside a single sheet.
 * Converting that to one JavaScript string blows past V8's ~512 MB max-string
 * limit, so the usual `read whole workbook` approach throws. Here we parse the
 * ZIP central directory ourselves (the whole 90 MB zip fits in memory fine),
 * then DEFLATE-decompress individual entries — small ones fully, and the giant
 * sheet as a *stream* of chunks — using fflate. That keeps peak memory bounded
 * regardless of how large the uncompressed sheet is.
 */

import { Inflate, inflateSync } from "fflate";

export interface ZipEntry {
  name: string;
  /** 0 = stored, 8 = deflate. */
  method: number;
  compSize: number;
  uncompSize: number;
  /** Offset of the local file header in the zip. */
  localOffset: number;
}

const u16 = (b: Uint8Array, o: number): number => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number): number =>
  (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
function u64(b: Uint8Array, o: number): number {
  // Safe for sizes well under 2^53 (xlsx entries never approach that).
  const lo = u32(b, o);
  const hi = u32(b, o + 4);
  return hi * 0x1_0000_0000 + lo;
}

/** Parse the central directory into a map of entry name -> metadata. */
export function readZipEntries(zip: Uint8Array): Map<string, ZipEntry> {
  const entries = new Map<string, ZipEntry>();
  const EOCD_SIG = 0x06054b50;
  const minEocd = 22;
  let eocd = -1;
  const lowest = Math.max(0, zip.length - minEocd - 65536);
  for (let i = zip.length - minEocd; i >= lowest; i--) {
    if (u32(zip, i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a valid .xlsx file (ZIP end-of-directory not found).");

  let cdCount = u16(zip, eocd + 10);
  let cdOffset = u32(zip, eocd + 16);

  // ZIP64 fallback (unusual for xlsx, but handle it).
  if (cdOffset === 0xffffffff || cdCount === 0xffff) {
    const locOff = eocd - 20;
    if (locOff >= 0 && u32(zip, locOff) === 0x07064b50) {
      const z64 = u64(zip, locOff + 8);
      if (u32(zip, z64) === 0x06064b50) {
        cdCount = u64(zip, z64 + 32);
        cdOffset = u64(zip, z64 + 48);
      }
    }
  }

  let p = cdOffset;
  for (let n = 0; n < cdCount; n++) {
    if (u32(zip, p) !== 0x02014b50) break; // central dir header sig
    const method = u16(zip, p + 10);
    let compSize = u32(zip, p + 20);
    let uncompSize = u32(zip, p + 24);
    const nameLen = u16(zip, p + 28);
    const extraLen = u16(zip, p + 30);
    const commentLen = u16(zip, p + 32);
    let localOffset = u32(zip, p + 42);
    const name = utf8(zip.subarray(p + 46, p + 46 + nameLen));

    if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff) {
      // Parse the ZIP64 extra field.
      let ep = p + 46 + nameLen;
      const eend = ep + extraLen;
      while (ep + 4 <= eend) {
        const id = u16(zip, ep);
        const sz = u16(zip, ep + 2);
        let dp = ep + 4;
        if (id === 0x0001) {
          if (uncompSize === 0xffffffff) {
            uncompSize = u64(zip, dp);
            dp += 8;
          }
          if (compSize === 0xffffffff) {
            compSize = u64(zip, dp);
            dp += 8;
          }
          if (localOffset === 0xffffffff) {
            localOffset = u64(zip, dp);
            dp += 8;
          }
        }
        ep += 4 + sz;
      }
    }

    entries.set(name, { name, method, compSize, uncompSize, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Byte range [start, end) of an entry's compressed data, read from its local header. */
function entryDataRange(zip: Uint8Array, e: ZipEntry): [number, number] {
  const o = e.localOffset;
  if (u32(zip, o) !== 0x04034b50) {
    throw new Error(`Corrupt .xlsx: bad local header for ${e.name}.`);
  }
  const nameLen = u16(zip, o + 26);
  const extraLen = u16(zip, o + 28);
  const start = o + 30 + nameLen + extraLen;
  return [start, start + e.compSize];
}

/** Fully decompress a (small) entry to bytes. */
export function readEntry(zip: Uint8Array, e: ZipEntry): Uint8Array {
  const [s, end] = entryDataRange(zip, e);
  const data = zip.subarray(s, end);
  if (e.method === 0) return data.slice();
  // method 8 = raw DEFLATE
  return inflateSync(data);
}

/** Fully decompress a (small) entry to a UTF-8 string. */
export function readEntryText(zip: Uint8Array, e: ZipEntry): string {
  return utf8(readEntry(zip, e));
}

/**
 * Stream-decompress an entry, calling `onText` with decoded UTF-8 chunks. After
 * each compressed block is fed in, `onFlush` is awaited — this is the backpressure
 * hook that lets the caller drain parsed rows to IndexedDB before more arrive, so
 * memory never balloons. `onProgress(doneBytes, totalBytes)` tracks compressed
 * progress.
 */
export async function streamEntryText(
  zip: Uint8Array,
  e: ZipEntry,
  onText: (text: string) => void,
  opts: {
    onFlush?: () => void | Promise<void>;
    onProgress?: (done: number, total: number) => void;
    chunkSize?: number;
  } = {},
): Promise<void> {
  const [start, end] = entryDataRange(zip, e);
  const total = end - start;
  const CH = opts.chunkSize ?? 1 << 20; // 1 MiB compressed slices
  const decoder = new TextDecoder("utf-8");

  if (e.method === 0) {
    for (let o = start; o < end; o += CH) {
      const slice = zip.subarray(o, Math.min(end, o + CH));
      onText(decoder.decode(slice, { stream: true }));
      opts.onProgress?.(o - start + slice.length, total);
      // eslint-disable-next-line no-await-in-loop
      if (opts.onFlush) await opts.onFlush();
    }
    onText(decoder.decode());
    return;
  }

  const inflate = new Inflate((chunk, final) => {
    onText(decoder.decode(chunk, { stream: !final }));
  });
  for (let o = start; o < end; o += CH) {
    const slice = zip.subarray(o, Math.min(end, o + CH));
    const final = o + CH >= end;
    inflate.push(slice, final); // synchronous -> fires the ondata callback above
    opts.onProgress?.(o - start + slice.length, total);
    // eslint-disable-next-line no-await-in-loop
    if (opts.onFlush) await opts.onFlush();
  }
}

function utf8(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes);
}
