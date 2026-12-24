import type { Bounds } from "./camera.js";

const MIN_RADIUS = 0.85;
const MAX_RADIUS = 5;
const SPACING_FRACTION = 0.28;

/** Mark radius in CSS pixels at the current zoom, from the average projected spacing. */
export function pointRadius(bounds: Bounds | null, placedCount: number, zoom: number): number {
  if (bounds === null || placedCount < 2) return MAX_RADIUS;
  // Fitting scales the footprint to the usable viewport. Keeping the same density
  // estimate after a pan avoids resizing the marks as clusters cross the frame.
  const width = Math.max(1, (bounds.maxX - bounds.minX) * zoom);
  const height = Math.max(1, (bounds.maxY - bounds.minY) * zoom);
  const spacing = Math.sqrt((width * height) / placedCount);
  return Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, spacing * SPACING_FRACTION));
}
