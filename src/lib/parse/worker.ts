/// <reference lib="webworker" />
import { deriveAll, readRawRows } from "./core";

const ctx = self as unknown as Worker;

ctx.onmessage = async (e: MessageEvent) => {
  const { file } = e.data as { file: File };
  try {
    ctx.postMessage({ type: "progress", phase: "reading", pct: 0, rowsParsed: 0 });
    const { headers, rawRows } = await readRawRows(file);

    ctx.postMessage({ type: "progress", phase: "deriving", pct: 0, rowsParsed: 0 });
    const res = deriveAll(rawRows, headers, (pct, rows) =>
      ctx.postMessage({ type: "progress", phase: "deriving", pct, rowsParsed: rows }),
    );

    if ("error" in res) {
      ctx.postMessage({ type: "error", message: res.error });
      return;
    }
    ctx.postMessage({ type: "done", ...res, headers });
  } catch (err) {
    ctx.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};

export {};
