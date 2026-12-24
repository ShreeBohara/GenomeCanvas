import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { GZIP_TRANSFER, gzipObjectKey } from "@genomecanvas/protocol";
import type { PlannedObject } from "./plan.js";

export interface GzipSource {
  readonly size: number;
  readonly sha256: string;
}

export function planGzipObject(raw: PlannedObject): PlannedObject | null {
  const key = gzipObjectKey(raw.key, raw.size);
  if (key === null) return null;

  // zlib writes a zero timestamp so retries with the same encoder are byte-identical.
  const bytes = gzipSync(raw.bytes, { level: 6 });
  if (bytes.byteLength >= raw.size) return null;
  return {
    key,
    fileName: raw.fileName,
    size: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    contentType: GZIP_TRANSFER.mediaType,
    cacheControl: raw.cacheControl,
    action: "put-if-absent",
    bytes,
    gzipSource: { size: raw.size, sha256: raw.sha256 },
  };
}

/** Different zlib versions may encode the same source differently. */
export function isGzipOf(bytes: Uint8Array, source: GzipSource): boolean {
  if (bytes.byteLength >= source.size) return false;
  try {
    const uncompressed = gunzipSync(bytes, { maxOutputLength: source.size });
    return (
      uncompressed.byteLength === source.size &&
      createHash("sha256").update(uncompressed).digest("hex") === source.sha256
    );
  } catch {
    return false;
  }
}
