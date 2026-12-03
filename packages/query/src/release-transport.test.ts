import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { expect, it, vi } from "vitest";
import { fetchReleaseFile } from "./release.js";

const folder = new URL("https://atlas.test/release/full/");
const bytes = new TextEncoder().encode(`{"rows":[]}\n${" ".repeat(70_000)}`);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const file = {
  path: `proteins.${sha256.slice(0, 16)}.json`,
  bytes: bytes.byteLength,
  sha256,
  format: "protein-index/1",
};

function gzipResponse(data: Uint8Array) {
  return new Response(gzipSync(data), { headers: { "Content-Type": "application/gzip" } });
}

it("decompresses the optional transfer and verifies the original manifest hash", async () => {
  const fetch = vi.fn(async () => gzipResponse(bytes));
  const result = await fetchReleaseFile(folder, file, { fetch });
  expect(new Uint8Array(result)).toEqual(bytes);
  expect(fetch).toHaveBeenCalledWith(new URL(`${file.path}?encoding=gzip`, folder), {});
});

it("requests a compressed full point map and verifies its decoded bytes", async () => {
  const points = { ...file, path: `points.${sha256.slice(0, 16)}.bin` };
  const fetch = vi.fn(async () => gzipResponse(bytes));
  expect(new Uint8Array(await fetchReleaseFile(folder, points, { fetch }))).toEqual(bytes);
  expect(fetch).toHaveBeenCalledWith(new URL(`${points.path}?encoding=gzip`, folder), {});
});

it("uses identity bytes from a legacy Worker or browser", async () => {
  const fetch = vi.fn(
    async () => new Response(bytes, { headers: { "Content-Type": "application/json" } }),
  );
  const result = await fetchReleaseFile(folder, file, { fetch });
  expect(new Uint8Array(result)).toEqual(bytes);
  expect(fetch).toHaveBeenCalledWith(new URL(`${file.path}?encoding=gzip`, folder), {});
  vi.stubGlobal("DecompressionStream", undefined);
  try {
    expect(new Uint8Array(await fetchReleaseFile(folder, file, { fetch }))).toEqual(bytes);
    expect(fetch).toHaveBeenLastCalledWith(new URL(file.path, folder), {});
  } finally {
    vi.unstubAllGlobals();
  }
});

it("rejects decompressed data with the wrong hash or either wrong length", async () => {
  const changed = bytes.slice();
  changed[0] = 0;
  for (const [input, code] of [
    [changed, "hash_mismatch"],
    [bytes.subarray(1), "length_mismatch"],
    [new Uint8Array(bytes.length + 1), "length_mismatch"],
  ] as const) {
    const fetch = vi.fn(async () => gzipResponse(input));
    await expect(fetchReleaseFile(folder, file, { fetch })).rejects.toMatchObject({ code });
  }
});

it("refuses a transport claiming gzip whose bytes cannot be decoded", async () => {
  const fetch = vi.fn(
    async () => new Response(bytes, { headers: { "Content-Type": "application/gzip" } }),
  );
  await expect(fetchReleaseFile(folder, file, { fetch })).rejects.toMatchObject({
    code: "file_unreachable",
  });
});
