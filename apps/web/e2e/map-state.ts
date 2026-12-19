// The map engine's state, read from its canvas when a test asks for it. The
// page writes nothing per frame for tests: a visitor's frames pay nothing.
import { expect, type Locator } from "@playwright/test";
import type { MapCanvas, MapState } from "../src/map-state.js";

export type { MapState };
export type CameraTriple = [cx: number, cy: number, zoom: number];

/** The state, or null before the map's engine has started. */
export function mapState(canvas: Locator): Promise<MapState | null> {
  return canvas.evaluate((node) => (node as MapCanvas).mapState?.() ?? null);
}

export async function startedState(canvas: Locator): Promise<MapState> {
  const state = await mapState(canvas);
  if (state === null) throw new Error("The map's engine has not started");
  return state;
}

/** Instances submitted in the last frame drawn: 0 before the first. */
export async function instancesDrawn(canvas: Locator): Promise<number> {
  return (await mapState(canvas))?.counters.instances ?? 0;
}

export async function cameraOf(canvas: Locator): Promise<CameraTriple> {
  const [cx, cy, zoom] = (await startedState(canvas)).camera;
  return [cx, cy, zoom];
}

/** Waits until no move or fade is under way. */
export async function settled(canvas: Locator): Promise<MapState> {
  await expect.poll(async () => (await mapState(canvas))?.moving ?? true).toBe(false);
  return startedState(canvas);
}
