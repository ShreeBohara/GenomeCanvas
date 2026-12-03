import type { Camera, Viewport } from "./camera.js";
import type { AtlasPoints } from "./atlas.js";

export interface MapTrace {
  readonly row: number;
  readonly xyz: Int8Array;
}
export const TRACE_SIZE = 32;
export const TRACE_LIMIT = 128;
export const TRACE_MIN_ZOOM = 32;
const GAP = TRACE_SIZE + 4;

/** All placed centres participate in crowding, even when their protein has no shape. */
export function visibleTraceRows(
  points: AtlasPoints,
  camera: Camera,
  viewport: Viewport,
): number[] {
  if (camera.zoom < TRACE_MIN_ZOOM) return [];
  type Centre = { row: number; x: number; y: number };
  const cells = new Map<string, Centre[]>();
  const halfW = viewport.width / 2,
    halfH = viewport.height / 2;
  for (let row = 0; row < points.x.length; row++) {
    const x = ((points.x[row] as number) - camera.cx) * camera.zoom;
    const y = ((points.y[row] as number) - camera.cy) * camera.zoom;
    if (
      !Number.isFinite(x) ||
      Math.abs(x) > halfW + TRACE_SIZE / 2 + GAP ||
      Math.abs(y) > halfH + TRACE_SIZE / 2 + GAP
    )
      continue;
    const key = `${Math.floor(x / GAP)},${Math.floor(y / GAP)}`;
    const entry = { row, x, y };
    const bucket = cells.get(key);
    if (bucket) bucket.push(entry);
    else cells.set(key, [entry]);
  }
  const visible: Centre[] = [];
  for (const entries of cells.values()) {
    if (entries.length !== 1) continue;
    const p = entries[0] as Centre;
    if (Math.abs(p.x) > halfW + TRACE_SIZE / 2 || Math.abs(p.y) > halfH + TRACE_SIZE / 2) continue;
    const col = Math.floor(p.x / GAP),
      line = Math.floor(p.y / GAP);
    let crowded = false;
    for (let dx = -1; dx <= 1 && !crowded; dx++)
      for (let dy = -1; dy <= 1 && !crowded; dy++) {
        if (dx !== 0 || dy !== 0)
          crowded =
            cells
              .get(`${col + dx},${line + dy}`)
              ?.some((other) => Math.max(Math.abs(p.x - other.x), Math.abs(p.y - other.y)) < GAP) ??
            false;
      }
    if (!crowded) visible.push(p);
  }
  return visible
    .sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y) || a.row - b.row)
    .map((p) => p.row);
}
/** Distance to the projected trace, in CSS pixels from its centre. */
export function traceDistance(x: number, y: number, xyz: Int8Array): number {
  let best = Infinity;
  for (let i = 3; i < xyz.length; i += 3) {
    const ax = ((xyz[i - 3] as number) * TRACE_SIZE) / 254,
      ay = (-(xyz[i - 2] as number) * TRACE_SIZE) / 254;
    const dx = ((xyz[i] as number) * TRACE_SIZE) / 254 - ax,
      dy = (-(xyz[i + 1] as number) * TRACE_SIZE) / 254 - ay;
    const d = dx * dx + dy * dy;
    const t = d ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / d)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

/** Fit readable outlines to the local density of the selected protein and its closest pair. */
export function comparisonZoom(points: AtlasPoints, row: number): number {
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
    // Identical map positions remain dots at every magnification.
    if (nearest > 0) zoom = Math.max(zoom, Math.ceil((1.1 * GAP) / nearest));
  }
  return Math.min(1024, zoom);
}
