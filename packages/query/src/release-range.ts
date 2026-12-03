import { ReleaseError } from "./errors.js";
import type { ReleaseFile } from "./manifest.js";
import { type LoadOptions, sha256Hex } from "./release.js";

function invalidRange(message: string): never {
  throw new ReleaseError("inconsistent", message);
}

export async function readExactBody(response: Response, size: number): Promise<ArrayBuffer> {
  if (!response.body) invalidRange("Empty range response");
  const reader = response.body.getReader();
  const result = new Uint8Array(size);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > size - offset) {
        void reader.cancel().catch(() => {});
        invalidRange("Range body exceeds the promised size");
      }
      result.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== size) invalidRange("Incomplete range");
  return result.buffer;
}

export async function fetchReleaseRange(
  folder: URL,
  pack: ReleaseFile,
  extent: { readonly offset: number; readonly bytes: number; readonly sha256: string },
  options: LoadOptions,
  label = "release",
): Promise<ArrayBuffer> {
  options.signal?.throwIfAborted();
  if (
    !Number.isSafeInteger(extent.offset) ||
    extent.offset < 0 ||
    !Number.isSafeInteger(extent.bytes) ||
    extent.bytes < 1 ||
    extent.offset > pack.bytes - extent.bytes ||
    !/^[0-9a-f]{64}$/.test(extent.sha256)
  )
    invalidRange("Invalid release range extent");
  const range = `${extent.offset}-${extent.offset + extent.bytes - 1}`;
  const response = await (options.fetch ?? globalThis.fetch)(new URL(pack.path, folder), {
    headers: { Range: `bytes=${range}` },
    ...(options.signal ? { signal: options.signal } : {}),
  });
  const length = response.headers.get("Content-Length");
  const encoding = response.headers.get("Content-Encoding");
  if (
    response.status !== 206 ||
    response.headers.get("Content-Range") !== `bytes ${range}/${pack.bytes}` ||
    (length !== null && length !== String(extent.bytes)) ||
    (encoding !== null && encoding !== "identity")
  ) {
    // In particular, cancel a 200 response before reading any of the full proteome pack.
    void response.body?.cancel().catch(() => {});
    invalidRange(`Server did not return the requested ${label} range`);
  }
  const data = await readExactBody(response, extent.bytes);
  if ((await sha256Hex(data)) !== extent.sha256) invalidRange("Release range digest mismatch");
  options.signal?.throwIfAborted();
  return data;
}
