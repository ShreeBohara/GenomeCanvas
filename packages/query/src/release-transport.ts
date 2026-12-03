import { GZIP_TRANSFER, supportsGzipTransfer } from "@genomecanvas/protocol";
import { ReleaseError } from "./errors.js";
import type { ReleaseFile } from "./manifest.js";

export function releaseTransferUrl(folder: URL, file: ReleaseFile): URL {
  const url = new URL(file.path, folder);
  if (typeof DecompressionStream === "function" && supportsGzipTransfer(file.path, file.bytes)) {
    url.searchParams.set(GZIP_TRANSFER.parameter, GZIP_TRANSFER.value);
  }
  return url;
}

export async function readReleaseTransfer(
  response: Response,
  file: ReleaseFile,
): Promise<ArrayBuffer> {
  const type = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (type !== GZIP_TRANSFER.mediaType) return response.arrayBuffer();
  if (response.body === null) {
    throw new ReleaseError("file_unreachable", `${file.path}: the gzip transfer has no body`);
  }

  // A corrupted or mismatched sidecar cannot inflate past the pinned byte count.
  const output = new Uint8Array(file.bytes);
  const reader = response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  let written = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (written + value.byteLength > output.byteLength) {
        await reader.cancel().catch(() => {});
        throw new ReleaseError("length_mismatch", `${file.path}: gzip exceeds the pinned size`);
      }
      output.set(value, written);
      written += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  return written === output.byteLength ? output.buffer : output.slice(0, written).buffer;
}
