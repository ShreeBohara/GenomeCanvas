import { describe, expect, it } from "vitest";
import type { AtlasPoints } from "./atlas.js";
import type { Camera, Viewport } from "./camera.js";
import { comparisonZoom, traceDistance, visibleTraceRows } from "./map-shapes.js";
describe("screen-space protein backbones", () => {
  const points = {
    x: new Float32Array([-48.67607, -48.53816, -48.477196, NaN]),
    y: new Float32Array([47.94766, 48.043293, 47.93908, NaN]),
    category: new Uint8Array(4),
  };
  const viewport = { width: 375, height: 240 };
  it("separates the deposited map positions for p53, RELA and RELB only at readable zoom", () => {
    const rows = (zoom: number) =>
      visibleTraceRows(points, { cx: -48.67607, cy: 47.94766, zoom }, viewport);
    expect(rows(43.37)).toEqual([]);
    expect(rows(300)).toEqual([{ row: 0, size: 32 }]);
    expect(rows(360)).toEqual([0, 1, 2].map((row) => ({ row, size: 32 })));
    expect(rows(720)).toEqual([0, 1, 2].map((row) => ({ row, size: 64 })));
  });
  it("allows a neighbouring dot just outside the view to suppress a visible outline", () => {
    expect(
      visibleTraceRows(
        { x: new Float32Array([0.47, 0.5]), y: new Float32Array(2), category: new Uint8Array(2) },
        { cx: 0, cy: 0, zoom: 400 },
        viewport,
      ),
    ).toEqual([]);
  });
  it("picks the projected residue sequence with Y up, including its farthest corners", () => {
    const xyz = new Int8Array([-127, -127, 1, 127, 127, 1]);
    expect(traceDistance(16, -16, xyz)).toBe(0);
    expect(traceDistance(16, 16, xyz)).toBeGreaterThan(20);
  });
});

// The scans over every point that the index replaced, kept as the reference it must agree with.
function scanVisibleTraceRows(points: AtlasPoints, camera: Camera, viewport: Viewport) {
  if (camera.zoom < 32) return [];
  type Centre = { row: number; x: number; y: number };
  const cells = new Map<string, Centre[]>();
  const halfW = viewport.width / 2,
    halfH = viewport.height / 2;
  for (let row = 0; row < points.x.length; row++) {
    const x = ((points.x[row] as number) - camera.cx) * camera.zoom;
    const y = ((points.y[row] as number) - camera.cy) * camera.zoom;
    if (!Number.isFinite(x) || Math.abs(x) > halfW + 100 || Math.abs(y) > halfH + 100) continue;
    const key = `${Math.floor(x / 36)},${Math.floor(y / 36)}`;
    const bucket = cells.get(key);
    if (bucket) bucket.push({ row, x, y });
    else cells.set(key, [{ row, x, y }]);
  }
  const visible: { row: number; x: number; y: number; size: 32 | 64 }[] = [];
  for (const entries of cells.values()) {
    if (entries.length !== 1) continue;
    const p = entries[0] as Centre;
    const col = Math.floor(p.x / 36),
      line = Math.floor(p.y / 36);
    let separation = Infinity;
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++) {
        if (dx === 0 && dy === 0) continue;
        for (const other of cells.get(`${col + dx},${line + dy}`) ?? [])
          separation = Math.min(
            separation,
            Math.max(Math.abs(p.x - other.x), Math.abs(p.y - other.y)),
          );
      }
    if (separation < 36) continue;
    const size = separation >= 68 ? 64 : 32;
    if (Math.abs(p.x) <= halfW + size / 2 && Math.abs(p.y) <= halfH + size / 2)
      visible.push({ ...p, size });
  }
  return visible
    .sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y) || a.row - b.row)
    .map(({ row, size }) => ({ row, size }));
}

function scanComparisonZoom(points: AtlasPoints, row: number): number {
  const separation = (a: number, b: number) =>
    Math.max(
      Math.abs((points.x[a] as number) - (points.x[b] as number)),
      Math.abs((points.y[a] as number) - (points.y[b] as number)),
    );
  const placed = Array.from(points.x.keys()).filter((i) => Number.isFinite(points.x[i]));
  const closest = placed
    .map((i) => ({ i, d: separation(row, i) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, 3);
  let zoom = 40;
  for (const { i } of closest) {
    let nearest = Infinity;
    for (const j of placed) if (i !== j) nearest = Math.min(nearest, separation(i, j));
    if (nearest > 0) zoom = Math.max(zoom, Math.ceil((1.1 * 36) / nearest));
  }
  return Math.min(1024, zoom);
}

function mapLike(n: number, seed: number): AtlasPoints {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const kind = random();
    if (kind < 0.03) {
      x[i] = Number.NaN;
      y[i] = Number.NaN;
    } else if (kind < 0.06 && i > 0) {
      x[i] = x[i - 1] as number;
      y[i] = y[i - 1] as number;
    } else if (kind < 0.5) {
      // Dense islands, as the map's families form.
      const island = Math.floor(random() * 12);
      x[i] = (island % 4) * 30 - 45 + (random() - 0.5) * 6;
      y[i] = Math.floor(island / 4) * 25 - 25 + (random() - 0.5) * 4;
    } else {
      x[i] = random() * 120 - 60;
      y[i] = random() * 80 - 40;
    }
  }
  return { x, y, category: new Uint8Array(n) };
}

describe("shape placement and comparison zoom from the spatial index", () => {
  const points = mapLike(4000, 7);
  let state = 99;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  it("chooses exactly the proteins and sizes a scan of every point chooses", () => {
    let nonEmpty = 0;
    for (let k = 0; k < 150; k++) {
      const camera = {
        cx: random() * 130 - 65,
        cy: random() * 90 - 45,
        zoom: 32 * 2 ** (random() * 4),
      };
      const viewport = random() < 0.5 ? { width: 1108, height: 656 } : { width: 375, height: 520 };
      const expected = scanVisibleTraceRows(points, camera, viewport);
      if (expected.length > 0) nonEmpty++;
      expect(visibleTraceRows(points, camera, viewport)).toEqual(expected);
    }
    // The comparison means nothing unless some views have room for shapes.
    expect(nonEmpty).toBeGreaterThan(30);
  });

  it("gives the comparison zoom a scan of every point gives", () => {
    const zooms = new Set<number>();
    for (let row = 0; row < points.x.length; row += 37) {
      if (!Number.isFinite(points.x[row])) continue;
      const zoom = scanComparisonZoom(points, row);
      zooms.add(zoom);
      expect(comparisonZoom(points, row)).toBe(zoom);
    }
    expect(zooms.size).toBeGreaterThan(3);
  });
});
