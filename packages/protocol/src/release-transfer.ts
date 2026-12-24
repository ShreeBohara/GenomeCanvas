export const GZIP_TRANSFER = {
  parameter: "encoding",
  value: "gzip",
  mediaType: "application/gzip",
} as const;

// Smaller objects save too little to justify a second R2 object.
const LARGE_ATLAS_JSON = /^(proteins|groups|unplaced|other-names)\.[0-9a-f]{16}\.json$/;
const POINT_MAP = /^points\.[0-9a-f]{16}\.bin$/;
const MIN_GZIP_BYTES = 64 * 1024;

export function supportsGzipTransfer(fileName: string, rawBytes: number): boolean {
  return (
    rawBytes >= MIN_GZIP_BYTES && (LARGE_ATLAS_JSON.test(fileName) || POINT_MAP.test(fileName))
  );
}

export function gzipObjectKey(rawKey: string, rawBytes: number): string | null {
  const fileName = rawKey.slice(rawKey.lastIndexOf("/") + 1);
  return supportsGzipTransfer(fileName, rawBytes) ? `gzip-v1/${rawKey}` : null;
}
