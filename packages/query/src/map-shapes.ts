import { ReleaseError } from "./errors.js";
import { parseFile, type ReleaseFile } from "./manifest.js";
import type { Points } from "./points.js";
import { type AtlasMap, type LoadOptions, sha256Hex } from "./release.js";
import { fetchReleaseRange, readExactBody } from "./release-range.js";

export type MapShapeDetail = 32 | 64;

export interface MapShape {
  readonly row: number;
  readonly xyz: Int8Array;
}

interface Extent {
  readonly offset: number;
  readonly bytes: number;
  readonly sha256: string;
}

export interface MapShapeTile {
  readonly bounds: readonly [number, number, number, number];
  readonly rows: readonly number[];
  readonly residues: readonly number[];
  readonly ranges: Readonly<Record<MapShapeDetail, Extent>>;
}

export interface MapShapeDirectory {
  readonly tileByRow: Int32Array;
  readonly tiles: readonly MapShapeTile[];
  readonly folder: string;
  readonly pack: ReleaseFile;
}

const HEADER = 84;
const TILE_BYTES = 98;
const TILE_ROWS = 64;

function invalid(detail: string): never {
  throw new ReleaseError("inconsistent", detail);
}

function descriptor(files: Readonly<Record<string, unknown>>, key: string, format: string) {
  const file = parseFile(files[key], key, format);
  if (file.path !== `${key}.${file.sha256.slice(0, 16)}.bin`)
    invalid("Map shape file has the wrong name");
  return file;
}

function digestAt(bytes: Uint8Array, at: number): string {
  return Array.from(bytes.subarray(at, at + 32), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function tileCount(n: number): number {
  if (n === 0) return 0;
  if (n <= TILE_ROWS) return 1;
  const left = Math.floor(n / 2);
  return tileCount(left) + tileCount(n - left);
}

/** Reconstruct median splits from authenticated map positions, including coincident points. */
function checkOwnership(points: Points, rows: number[], owners: Int32Array): void {
  let tile = 0;
  function visit(members: number[], depth: number): void {
    if (members.length <= TILE_ROWS) {
      for (const row of members)
        if (owners[row] !== tile) invalid("Map shape in wrong spatial tile");
      tile++;
      return;
    }
    const axis = depth % 2 === 0 ? points.x : points.y;
    members.sort((a, b) => (axis[a] as number) - (axis[b] as number) || a - b);
    const middle = Math.floor(members.length / 2);
    visit(members.slice(0, middle), depth + 1);
    visit(members.slice(middle), depth + 1);
  }
  visit(rows, 0);
}

function decode(data: ArrayBuffer, map: AtlasMap, pack: ReleaseFile): MapShapeDirectory {
  const bytes = new Uint8Array(data);
  const view = new DataView(data);
  const u32 = (offset: number) => view.getUint32(offset, true);
  if (
    bytes.length < HEADER ||
    String.fromCharCode(...bytes.subarray(0, 4)) !== "GCSD" ||
    view.getUint16(4, true) !== 1 ||
    view.getUint16(6, true) !== HEADER ||
    u32(8) !== map.points.count ||
    digestAt(bytes, 20) !== map.manifest.files.points.sha256 ||
    digestAt(bytes, 52) !== pack.sha256
  )
    invalid("Map shape directory belongs to a different map or pack");
  const count = u32(12);
  const groups = u32(16);
  if (
    count > map.points.placedCount ||
    groups !== tileCount(count) ||
    data.byteLength !== HEADER + count * 8 + groups * TILE_BYTES
  )
    invalid("Map shape directory has inconsistent counts");
  const owners = new Int32Array(map.points.count).fill(-1);
  const allRows: number[] = [];
  const tiles: MapShapeTile[] = [];
  let offset = HEADER;
  let packOffset = 0;
  for (let id = 0; id < groups; id++) {
    if (offset + TILE_BYTES > data.byteLength) invalid("Incomplete map tile directory");
    const n = view.getUint16(offset, true);
    if (n < 1 || n > TILE_ROWS || offset + TILE_BYTES + 8 * n > data.byteLength)
      invalid("Invalid map tile size");
    const bounds: [number, number, number, number] = [
      view.getFloat32(offset + 2, true),
      view.getFloat32(offset + 6, true),
      view.getFloat32(offset + 10, true),
      view.getFloat32(offset + 14, true),
    ];
    offset += 18;
    const rows: number[] = [];
    const residues: number[] = [];
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < n; i++, offset += 8) {
      const row = u32(offset);
      const length = u32(offset + 4);
      const x = map.points.x[row];
      const y = map.points.y[row];
      if (
        row <= (rows.at(-1) ?? -1) ||
        owners[row] !== -1 ||
        length < 1 ||
        x === undefined ||
        y === undefined ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      )
        invalid("Map shape belongs to a repeated, absent, or unplaced protein");
      owners[row] = id;
      allRows.push(row);
      rows.push(row);
      residues.push(length);
      xs.push(x);
      ys.push(y);
    }
    if (
      bounds[0] !== Math.min(...xs) ||
      bounds[1] !== Math.min(...ys) ||
      bounds[2] !== Math.max(...xs) ||
      bounds[3] !== Math.max(...ys)
    )
      invalid("Map tile bounds disagree with its protein positions");
    const range = (detail: MapShapeDetail): Extent => {
      const start = u32(offset);
      const size = u32(offset + 4);
      const sha256 = digestAt(bytes, offset + 8);
      const expected = residues.reduce((sum, length) => sum + 4 + 3 * Math.min(length, detail), 0);
      if (start !== packOffset || size !== expected || start + size > pack.bytes)
        invalid("Invalid map shape range");
      offset += 40;
      packOffset += size;
      return { offset: start, bytes: size, sha256 };
    };
    tiles.push({ bounds, rows, residues, ranges: { 32: range(32), 64: range(64) } });
  }
  if (offset !== data.byteLength || packOffset !== pack.bytes || allRows.length !== count)
    invalid("Map shape directory has trailing or missing data");
  checkOwnership(map.points, allRows, owners);
  return { tileByRow: owners, tiles, folder: map.folder.href, pack };
}

export async function loadMapShapeDirectory(
  map: AtlasMap,
  options: LoadOptions = {},
): Promise<MapShapeDirectory | null> {
  options.signal?.throwIfAborted();
  const files = map.manifest.shapeFiles ?? {};
  if (Object.keys(files).length === 0) return null;
  if (!map.manifest.sources.some((source) => source.id === "alphafold-db"))
    invalid("Map shapes lack model provenance");
  const directory = descriptor(files, "shape-directory", "map-shape-directory/1");
  const pack = descriptor(files, "shape-pack", "map-shapes/1");
  const limit = map.points.placedCount;
  if (
    directory.bytes < HEADER ||
    directory.bytes > HEADER + 8 * limit + TILE_BYTES * tileCount(limit)
  )
    invalid("Map shape directory exceeds the edition size");
  const response = await (options.fetch ?? globalThis.fetch)(
    new URL(directory.path, map.folder),
    options.signal ? { signal: options.signal } : {},
  );
  if (response.status !== 200) {
    void response.body?.cancel().catch(() => {});
    invalid("Map shape directory could not be read");
  }
  const data = await readExactBody(response, directory.bytes);
  if ((await sha256Hex(data)) !== directory.sha256) invalid("Map shape directory digest mismatch");
  options.signal?.throwIfAborted();
  return decode(data, map, pack);
}

export async function loadMapShapeTile(
  directory: MapShapeDirectory,
  tileIndex: number,
  detail: MapShapeDetail,
  options: LoadOptions = {},
): Promise<readonly MapShape[]> {
  const tile = directory.tiles[tileIndex];
  if (!Number.isInteger(tileIndex) || !tile || (detail !== 32 && detail !== 64))
    invalid("Unknown map shape tile or detail");
  const data = await fetchReleaseRange(
    new URL(directory.folder),
    directory.pack,
    tile.ranges[detail],
    options,
  );
  const view = new DataView(data);
  let at = 0;
  return tile.rows.map((row, i) => {
    const n = 3 * Math.min(tile.residues[i] as number, detail);
    if (view.getUint32(at, true) !== row) invalid("Map geometry belongs to a different protein");
    const xyz = new Int8Array(data, at + 4, n);
    if (xyz.includes(-128)) invalid("Invalid map shape coordinate");
    at += 4 + n;
    return { row, xyz };
  });
}
