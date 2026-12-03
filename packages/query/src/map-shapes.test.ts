import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { parseManifest } from "./manifest.js";
import { loadMapShapeDirectory, loadMapShapeTile } from "./map-shapes.js";
import { decodePoints } from "./points.js";
import type { AtlasMap } from "./release.js";
import { encodePoints, fakeDocuments, fakeRelease, fromHex, sha256 } from "./test-utils.js";

const vector = JSON.parse(
  readFileSync(new URL("../../protocol/vectors/map-shapes-1.json", import.meta.url), "utf8"),
) as Record<"shape-directory" | "shape-pack", string>;

function entry(stem: string, bytes: ArrayBuffer, format: string) {
  const hash = sha256(bytes);
  return {
    path: `${stem}.${hash.slice(0, 16)}.bin`,
    bytes: bytes.byteLength,
    sha256: hash,
    format,
  };
}

function fixture(transform?: (directory: DataView, pack: Uint8Array) => void) {
  const data = fromHex(vector["shape-directory"]);
  const pack = fromHex(vector["shape-pack"]);
  transform?.(new DataView(data), new Uint8Array(pack));
  const raw = fakeRelease().manifest;
  const base = parseManifest(raw);
  const files = {
    "shape-directory": entry("shape-directory", data, "map-shape-directory/1"),
    "shape-pack": entry("shape-pack", pack, "map-shapes/1"),
  };
  const manifest = parseManifest({ ...raw, files: { ...base.files, ...files } });
  const map: AtlasMap = {
    folder: new URL("https://example.org/release/atlas-test/"),
    manifest: {
      ...manifest,
      sha256: "f".repeat(64),
      fileName: "manifest.json",
      sources: [
        {
          id: "alphafold-db",
          name: "AlphaFold DB",
          version: "test",
          licence: "CC BY 4.0",
          licenceUrl: "https://example.org",
          attribution: "Example",
        },
      ],
    },
    points: decodePoints(encodePoints(fakeDocuments().points)),
  };
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith(files["shape-directory"].path)) return new Response(data);
    const header = new Headers(init?.headers).get("Range");
    const match = header?.match(/^bytes=(\d+)-(\d+)$/);
    if (!match || !path.endsWith(files["shape-pack"].path)) throw Error("Unexpected request");
    const start = Number(match[1]);
    const end = Number(match[2]);
    return new Response(pack.slice(start, end + 1), {
      status: 206,
      headers: { "Content-Range": `bytes ${start}-${end}/${pack.byteLength}` },
    });
  });
  return { map, fetch, data, pack, files };
}

describe("verified spatial map shapes", () => {
  it("authenticates the shared binary vector and requests just the chosen level", async () => {
    const { map, fetch, files } = fixture();
    const { signal } = new AbortController();
    const directory = await loadMapShapeDirectory(map, { fetch, signal });
    if (!directory) throw Error("Missing directory");
    expect([...directory.tileByRow]).toEqual([0, -1, -1]);
    expect(directory.tiles[0]?.bounds).toEqual([1.5, -2, 1.5, -2]);
    const shapes = await loadMapShapeTile(directory, 0, 64, { fetch, signal });
    expect(shapes.map((s) => [s.row, [...s.xyz]])).toEqual([
      [0, [-127, -64, 0, 0, 64, 0, 127, -64, 0]],
    ]);
    expect(fetch.mock.calls).toEqual([
      [new URL(files["shape-directory"].path, map.folder), { signal }],
      [
        new URL(files["shape-pack"].path, map.folder),
        { headers: { Range: "bytes=13-25" }, signal },
      ],
    ]);
  });

  it("keeps absent and broken optional shapes isolated from verified map rows", async () => {
    const { map, fetch } = fixture();
    const historic = { ...map, manifest: { ...map.manifest, shapeFiles: {} } };
    expect(await loadMapShapeDirectory(historic, { fetch })).toBeNull();
    const broken = { ...map, manifest: { ...map.manifest, shapeFiles: { "shape-pack": {} } } };
    await expect(loadMapShapeDirectory(broken, { fetch })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    expect(map.points.placedCount).toBe(2);
  });

  it.each([
    ["point digest", 20, 0],
    ["pack digest", 52, 0],
    ["tile bounds", 86, 0xff],
    ["unplaced owner", 102, 2],
    ["size", 110, 1],
    ["range overlap", 150, 0],
  ] as const)("rejects a rehashed directory with wrong %s", async (_, at, value) => {
    const { map, fetch } = fixture((view) => view.setUint8(at, value));
    await expect(loadMapShapeDirectory(map, { fetch })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("checks the directory length and digest before decoding it", async () => {
    const { map, data } = fixture();
    const corrupt = data.slice(0);
    new Uint8Array(corrupt).fill(0);
    for (const body of [corrupt, data.slice(0, -1), new ArrayBuffer(data.byteLength + 10)]) {
      await expect(
        loadMapShapeDirectory(map, { fetch: async () => new Response(body) }),
      ).rejects.toThrow();
    }
  });

  it("rejects a full-pack response, an incorrect range, and changed range bytes", async () => {
    const { map, fetch } = fixture();
    const directory = await loadMapShapeDirectory(map, { fetch });
    if (!directory) throw Error("Missing directory");
    const cancel = vi.fn();
    const full = new Response(new ReadableStream({ cancel }), { status: 200 });
    await expect(loadMapShapeTile(directory, 0, 32, { fetch: async () => full })).rejects.toThrow();
    expect(cancel).toHaveBeenCalledOnce();
    for (const header of ["bytes 13-25/26", "bytes 0-12/27", "bytes 0-12/26"]) {
      await expect(
        loadMapShapeTile(directory, 0, 32, {
          fetch: async () =>
            new Response(new Uint8Array(13), { status: 206, headers: { "Content-Range": header } }),
        }),
      ).rejects.toThrow();
    }
  });

  it.each([
    [0, 1, "different protein"],
    [4, 128, "coordinate"],
  ] as const)(
    "checks geometry bytes even with a matching range digest at offset %d",
    async (at, value, error) => {
      const { map, fetch } = fixture((directory, pack) => {
        pack[at] = value;
        new Uint8Array(directory.buffer).set(new Uint8Array(fromHex(sha256(pack))), 52);
        new Uint8Array(directory.buffer).set(
          new Uint8Array(fromHex(sha256(pack.slice(0, 13)))),
          118,
        );
      });
      const directory = await loadMapShapeDirectory(map, { fetch });
      if (!directory) throw Error("Missing directory");
      await expect(loadMapShapeTile(directory, 0, 32, { fetch })).rejects.toThrow(error);
    },
  );

  it("checks spatial ownership even when both tiles share their bounding box", async () => {
    const { map } = fixture();
    const pointBytes = encodePoints(Array.from({ length: 66 }, () => [1, 2, 0] as const));
    const points = decodePoints(pointBytes);
    const blockSize = 98 + 33 * 8;
    const data = new ArrayBuffer(84 + 2 * blockSize);
    const bytes = new Uint8Array(data);
    const view = new DataView(data);
    bytes.set(new TextEncoder().encode("GCSD"));
    view.setUint16(4, 1, true);
    view.setUint16(6, 84, true);
    view.setUint32(8, 66, true);
    view.setUint32(12, 66, true);
    view.setUint32(16, 2, true);
    const pointFile = entry("points", pointBytes, "points/1");
    const packFile = entry("shape-pack", new ArrayBuffer(66 * 7 * 2), "map-shapes/1");
    bytes.set(new Uint8Array(fromHex(pointFile.sha256)), 20);
    bytes.set(new Uint8Array(fromHex(packFile.sha256)), 52);
    for (let group = 0; group < 2; group++) {
      const at = 84 + group * blockSize;
      view.setUint16(at, 33, true);
      for (const [i, value] of [1, 2, 1, 2].entries()) view.setFloat32(at + 2 + 4 * i, value, true);
      for (let i = 0; i < 33; i++) {
        view.setUint32(at + 18 + i * 8, 33 * group + i, true);
        view.setUint32(at + 22 + i * 8, 1, true);
      }
      const ranges = at + 18 + 8 * 33;
      for (let i = 0; i < 2; i++) {
        view.setUint32(ranges + 40 * i, (group * 2 + i) * 231, true);
        view.setUint32(ranges + 40 * i + 4, 231, true);
      }
    }
    function read() {
      const descriptor = entry("shape-directory", data, "map-shape-directory/1");
      const manifest = {
        ...map.manifest,
        files: { ...map.manifest.files, points: pointFile },
        rowCount: 66,
        placedCount: 66,
        shapeFiles: { "shape-directory": descriptor, "shape-pack": packFile },
      };
      return loadMapShapeDirectory(
        { ...map, points, manifest },
        { fetch: async () => new Response(data) },
      );
    }
    expect((await read())?.tiles).toHaveLength(2);
    // Adjacent coincident rows trade owners. Counts, sort order, bounds and digests still agree.
    view.setUint32(84 + 18 + 32 * 8, 33, true);
    view.setUint32(84 + blockSize + 18, 32, true);
    await expect(read()).rejects.toThrow("wrong spatial tile");
  });

  it("aborts before any file or tile request", async () => {
    const { map, fetch } = fixture();
    const signal = AbortSignal.abort();
    await expect(loadMapShapeDirectory(map, { fetch, signal })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
    const directory = await loadMapShapeDirectory(map, { fetch });
    if (!directory) throw Error("Missing directory");
    await expect(loadMapShapeTile(directory, 0, 64, { fetch, signal })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
  });
});
