import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { loadClosest, parseClosest } from "./closest.js";
import { type Manifest, parseManifest } from "./manifest.js";
import { fakeRelease } from "./test-utils.js";

const ROWS = 300;
const EMPTY = 0xffffffff;
const folder = new URL("https://example.org/release/");
const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Row 257 is closest to rows 3 and 299; no other row has a list. */
function pack(change: (view: DataView) => void = () => {}): Uint8Array {
  const data = new Uint8Array(60 * ROWS);
  const view = new DataView(data.buffer);
  for (let row = 0; row < ROWS; row++)
    for (let i = 0; i < 10; i++) view.setUint32(60 * row + 4 * i, EMPTY, true);
  const at = 60 * 257;
  view.setUint32(at, 3, true);
  view.setUint32(at + 4, 299, true);
  view.setInt16(at + 40, 9421, true);
  view.setInt16(at + 42, -17, true);
  change(view);
  return data;
}

function edition(change: Record<string, unknown> = {}, data = pack()) {
  const directory = new TextEncoder().encode(
    JSON.stringify({
      format: "closest-directory/1",
      kind: "predicted",
      count: 10,
      rows_per_block: 256,
      similarity_scale: 10_000,
      method: "Cosine similarity",
      blocks: [sha256(data.slice(0, 60 * 256)), sha256(data.slice(60 * 256))],
      ...change,
    }),
  );
  const file = (key: string, bytes: Uint8Array, extension: string, format: string) => ({
    path: `${key}.${sha256(bytes).slice(0, 16)}.${extension}`,
    bytes: bytes.length,
    sha256: sha256(bytes),
    format,
  });
  const packFile = file("closest-pack", data, "bin", "closest-pack/1");
  const manifest: Manifest = {
    ...parseManifest(fakeRelease().manifest),
    rowCount: ROWS,
    closestFiles: {
      directory: file("closest", directory, "json", "closest-directory/1"),
      pack: packFile,
    },
  };
  const ranges: string[] = [];
  const fetch = vi.fn(async (url: URL | RequestInfo, init?: RequestInit) => {
    if (!String(url).endsWith(packFile.path)) return new Response(directory);
    const range = new Headers(init?.headers).get("Range") ?? "";
    ranges.push(range);
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(range) ?? [];
    return new Response(data.slice(Number(from), Number(to) + 1), {
      status: 206,
      headers: { "Content-Range": `bytes ${from}-${to}/${data.length}` },
    });
  });
  return { manifest, fetch, ranges };
}

it("reads one protein's closest from the block around it, not the whole file", async () => {
  const { manifest, fetch, ranges } = edition();
  expect(await loadClosest({ folder, manifest }, 257, { fetch })).toEqual({
    proteins: [
      { row: 3, similarity: 0.9421 },
      { row: 299, similarity: -0.0017 },
    ],
    method: "Cosine similarity",
  });
  expect(ranges).toEqual([`bytes=${60 * 256}-${60 * ROWS - 1}`]);
});

it("says that a protein without a vector has none", async () => {
  const { manifest, fetch } = edition();
  expect((await loadClosest({ folder, manifest }, 0, { fetch }))?.proteins).toEqual([]);
});

it("asks for nothing from an edition published before the file", async () => {
  const { manifest, fetch } = edition();
  const older = { ...manifest, closestFiles: { directory: undefined, pack: undefined } };
  expect(await loadClosest({ folder, manifest: older }, 257, { fetch })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it("refuses a block, a directory or a row that is not the edition's", async () => {
  const bad = edition({ blocks: ["0".repeat(64), "0".repeat(64)] });
  await expect(loadClosest({ folder, manifest: bad.manifest }, 257, bad)).rejects.toThrow(/digest/);
  for (const change of [{ kind: "measured" }, { count: 5 }, { blocks: [] }, { method: "" }]) {
    const { manifest, fetch } = edition(change);
    await expect(loadClosest({ folder, manifest }, 257, { fetch })).rejects.toMatchObject({
      code: "closest_invalid",
    });
  }
  const { manifest, fetch } = edition();
  await expect(loadClosest({ folder, manifest }, ROWS, { fetch })).rejects.toThrow(/no row/);
});

it.each([
  ["itself", (v: DataView) => v.setUint32(60 * 257, 257, true)],
  ["a protein twice", (v: DataView) => v.setUint32(60 * 257 + 4, 3, true)],
  ["a row that does not exist", (v: DataView) => v.setUint32(60 * 257, ROWS, true)],
  ["the less similar first", (v: DataView) => v.setInt16(60 * 257 + 42, 9500, true)],
  ["a protein after a gap", (v: DataView) => v.setUint32(60 * 257 + 12, 5, true)],
  ["a similarity without a protein", (v: DataView) => v.setInt16(60 * 257 + 44, 1, true)],
])("refuses a list with %s", (_, change) => {
  const block = pack(change).slice(60 * 256).buffer;
  expect(() => parseClosest(block, 60, 257, ROWS)).toThrow();
});
