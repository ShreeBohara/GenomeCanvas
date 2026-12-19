import { type Camera, screenToWorld, type Viewport, worldToScreen } from "./camera.js";
import type { PointIndex } from "./point-index.js";

/**
 * The index of the point nearest to (wx, wy) within `maxDistance` world units,
 * or -1. A brute-force scan, kept as the reference the spatial index is tested
 * against. Ties go to the lower index, so the answer is deterministic.
 */
export function nearestPoint(
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  wx: number,
  wy: number,
  maxDistance: number,
): number {
  let best = -1;
  let bestSquared = maxDistance * maxDistance;
  for (let i = 0; i < xs.length; i++) {
    const dx = (xs[i] as number) - wx;
    const dy = (ys[i] as number) - wy;
    const squared = dx * dx + dy * dy;
    if (squared < bestSquared || (squared === bestSquared && best === -1)) {
      best = i;
      bestSquared = squared;
    }
  }
  return best;
}

/** The point nearest a screen position, within `maxPixels` CSS pixels. */
export function nearestPointOnScreen(
  camera: Camera,
  viewport: Viewport,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  sx: number,
  sy: number,
  maxPixels: number,
): number {
  const [wx, wy] = screenToWorld(camera, viewport, sx, sy);
  return nearestPoint(xs, ys, wx, wy, maxPixels / camera.zoom);
}

/** What the picker needs to know about the points as they are drawn. */
export interface DrawnPoints {
  readonly index: PointIndex;
  readonly camera: Camera;
  readonly viewport: Viewport;
  /** The radius ordinary points are drawn at, in CSS pixels. */
  readonly radius: number;
  /** A point drawn larger than the rest and over all of them, and its radius, if any. */
  readonly raised: { readonly instance: number; readonly radius: number } | null;
  /** How strongly a point is drawn: 0 for not at all, below 1 for faintly, 1 in full. */
  readonly strength: (instance: number) => number;
  /** False for a point drawn as a shape rather than a dot: it has no disc to point at. */
  readonly hasDisc: (instance: number) => boolean;
}

/**
 * The point a reader is pointing at: the dot drawn on top at (sx, sy), so a
 * click selects exactly the dot under it whatever its neighbours' centres. A
 * dot in full is drawn over a faint one and a later dot over an earlier one,
 * as the GPU draws them. Only where no dot is drawn does the nearest visible
 * point within `tolerance` CSS pixels count, for a finger or a pointer that
 * lands just beside one.
 */
export function pickDrawnPoint(
  points: DrawnPoints,
  sx: number,
  sy: number,
  tolerance: number,
): number {
  const { camera, viewport, index, raised } = points;
  const [wx, wy] = screenToWorld(camera, viewport, sx, sy);
  if (raised !== null && raised.instance >= 0) {
    const [rx, ry] = worldToScreen(
      camera,
      viewport,
      index.x(raised.instance),
      index.y(raised.instance),
    );
    if (Math.hypot(rx - sx, ry - sy) <= raised.radius) return raised.instance;
  }
  let top = -1;
  let topInFull = false;
  index.forEachWithin(wx, wy, points.radius / camera.zoom, (instance) => {
    if (!points.hasDisc(instance)) return;
    const strength = points.strength(instance);
    if (strength <= 0) return;
    const inFull = strength >= 1;
    if ((inFull && !topInFull) || (inFull === topInFull && instance > top)) {
      top = instance;
      topInFull = inFull;
    }
  });
  if (top >= 0) return top;
  return index.nearest(wx, wy, tolerance / camera.zoom, (i) => points.strength(i) > 0);
}
