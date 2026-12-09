/// <reference lib="webworker" />
import { ingestFileToDB, type IngestProgress } from "./core";

const ctx = self as unknown as Worker;

ctx.onmessage = async (e: MessageEvent) => {
  const { file } = e.data as { file: File };
  try {
    const result = await ingestFileToDB(file, (p: IngestProgress) =>
      ctx.postMessage({ type: "progress", ...p }),
    );
    ctx.postMessage({ type: "done", summary: result.summary, analytics: result.analytics });
  } catch (err) {
    ctx.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};

export {};
