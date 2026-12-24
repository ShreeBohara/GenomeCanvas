import type { Atlas, Counters, Region } from "@genomecanvas/engine";

/** What the map engine is doing, read when a test or a measuring script asks for it. */
export interface MapState {
  readonly camera: readonly [cx: number, cy: number, zoom: number];
  readonly viewport: readonly [width: number, height: number];
  /** The canvas's drawing buffer, in device pixels. */
  readonly drawingBuffer: readonly [width: number, height: number];
  readonly pixelRatio: number;
  readonly region: Region;
  readonly counters: Counters;
  /** The row under the pointer, or -1. */
  readonly hovered: number;
  readonly moving: boolean;
  readonly hasContext: boolean;
  readonly roleStrengths: readonly number[];
  /** How strongly the dots are drawn that stand outside a chosen protein's company. */
  readonly restStrength: number;
}

export interface MapCanvas extends HTMLCanvasElement {
  mapState?: () => MapState;
}

/**
 * Lets tests and tools read the map's state from its canvas on demand. Nothing
 * is written per frame: a visitor's frames pay nothing for it.
 */
export function exposeMapState(canvas: HTMLCanvasElement, atlas: Atlas): () => void {
  const read = (): MapState => {
    const camera = atlas.camera();
    const viewport = atlas.viewport();
    return {
      camera: [camera.cx, camera.cy, camera.zoom],
      viewport: [viewport.width, viewport.height],
      drawingBuffer: [canvas.width, canvas.height],
      pixelRatio: atlas.pixelRatio(),
      region: atlas.region(),
      counters: atlas.counters(),
      hovered: atlas.hovered(),
      moving: atlas.moving(),
      hasContext: atlas.hasContext(),
      roleStrengths: Array.from(atlas.roleStrengths()),
      restStrength: atlas.restStrength(),
    };
  };
  Object.defineProperty(canvas, "mapState", { configurable: true, value: read });
  return () => {
    delete (canvas as MapCanvas).mapState;
  };
}
