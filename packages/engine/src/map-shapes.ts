import type { Camera, Viewport } from "./camera.js";
import type { AtlasPoints } from "./atlas.js";
import { indexPoints, type PointIndex } from "./point-index.js";

export interface TracePlacement {
  readonly row: number;
  readonly size: 32 | 64;
}
export interface MapTrace extends TracePlacement {
  readonly xyz: Int8Array;
}
export const TRACE_SIZE = 32;
export const TRACE_LIMIT = 128;
export const TRACE_MIN_ZOOM = 32;
const GAP = TRACE_SIZE + 4;

// One index per set of positions, built the first time it is asked about.
const indexes = new WeakMap<Float32Array, PointIndex>();
function indexOf(points: AtlasPoints): PointIndex {
  let index = indexes.get(points.x);
  if (index === undefined) {
    index = indexPoints(points.x, points.y);
    indexes.set(points.x, index);
  }
  return index;
}

// Centres this far outside the view, in CSS pixels, can still crowd a visible one.
const MARGIN = 32 + 68;

/** All placed centres participate in crowding, even when their protein has no shape. */
export function visibleTraceRows(
  points: AtlasPoints,
  camera: Camera,
  viewport: Viewport,
): TracePlacement[] {
  if (camera.zoom < TRACE_MIN_ZOOM) return [];
  type Centre = { row: number; x: number; y: number };
  const cells = new Map<string, Centre[]>();
  const halfW = viewport.width / 2,
    halfH = viewport.height / 2;
  // One CSS pixel of slack, so rounding at the edge of the query cannot drop a
  // centre the test in screen pixels below would keep.
  const reachX = (halfW + MARGIN + 1) / camera.zoom;
  const reachY = (halfH + MARGIN + 1) / camera.zoom;
  const near: number[] = [];
  indexOf(points).forEachInRect(
    camera.cx - reachX,
    camera.cy - reachY,
    camera.cx + reachX,
    camera.cy + reachY,
    (row) => near.push(row),
  );
  near.sort((a, b) => a - b);
  for (const row of near) {
    const x = ((points.x[row] as number) - camera.cx) * camera.zoom;
    const y = ((points.y[row] as number) - camera.cy) * camera.zoom;
    if (!Number.isFinite(x) || Math.abs(x) > halfW + MARGIN || Math.abs(y) > halfH + MARGIN)
      continue;
    const key = `${Math.floor(x / GAP)},${Math.floor(y / GAP)}`;
    const entry = { row, x, y };
    const bucket = cells.get(key);
    if (bucket) bucket.push(entry);
    else cells.set(key, [entry]);
  }
  const visible: (Centre & TracePlacement)[] = [];
  for (const entries of cells.values()) {
    if (entries.length !== 1) continue;
    const p = entries[0] as Centre;
    const col = Math.floor(p.x / GAP),
      line = Math.floor(p.y / GAP);
    let separation = Infinity;
    for (let dx = -2; dx <= 2 && separation >= GAP; dx++)
      for (let dy = -2; dy <= 2 && separation >= GAP; dy++) {
        if (dx === 0 && dy === 0) continue;
        for (const other of cells.get(`${col + dx},${line + dy}`) ?? []) {
          separation = Math.min(
            separation,
            Math.max(Math.abs(p.x - other.x), Math.abs(p.y - other.y)),
          );
          if (separation < GAP) break;
        }
      }
    if (separation < GAP) continue;
    const size = separation >= 68 ? 64 : 32;
    if (Math.abs(p.x) <= halfW + size / 2 && Math.abs(p.y) <= halfH + size / 2)
      visible.push({ ...p, size });
  }
  return visible
    .sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y) || a.row - b.row)
    .map(({ row, size }) => ({ row, size }));
}
/** Distance to the projected trace, in CSS pixels from its centre. */
export function traceDistance(
  x: number,
  y: number,
  xyz: Int8Array,
  size: number = TRACE_SIZE,
): number {
  let best = Infinity;
  for (let i = 3; i < xyz.length; i += 3) {
    const ax = ((xyz[i - 3] as number) * size) / 254,
      ay = (-(xyz[i - 2] as number) * size) / 254;
    const dx = ((xyz[i] as number) * size) / 254 - ax,
      dy = (-(xyz[i + 1] as number) * size) / 254 - ay;
    const d = dx * dx + dy * dy;
    const t = d ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / d)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

/** Fit readable outlines to the local density of the selected protein and its closest pair. */
export function comparisonZoom(points: AtlasPoints, row: number): number {
  const index = indexOf(points);
  const separation = (a: number, b: number) =>
    Math.max(
      Math.abs((points.x[a] as number) - (points.x[b] as number)),
      Math.abs((points.y[a] as number) - (points.y[b] as number)),
    );
  // The protein itself is among its three closest, at no distance.
  const closest = index.nearestChebyshev(points.x[row] as number, points.y[row] as number, 3);
  let zoom = 40;
  for (const i of closest) {
    const [other] = index.nearestChebyshev(points.x[i] as number, points.y[i] as number, 1, i);
    const nearest = other === undefined ? Number.POSITIVE_INFINITY : separation(i, other);
    // Identical map positions remain dots at every magnification.
    if (nearest > 0) zoom = Math.max(zoom, Math.ceil((1.1 * GAP) / nearest));
  }
  return Math.min(1024, zoom);
}
