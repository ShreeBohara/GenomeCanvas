import {
  BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  RawShaderMaterial,
  Scene,
  Camera as ThreeCamera,
  WebGLRenderer,
} from "three";
import {
  type Bounds,
  boundsOf,
  type Camera,
  cameraOnPoint,
  easeInOut,
  fitBoundsInside,
  type Insets,
  interpolateCamera,
  NO_INSETS,
  offsetForInsets,
  panByPixels,
  type Viewport,
  worldToScreen,
  type ZoomLimits,
  zoomAt,
} from "./camera.js";
import { parseHexColour } from "./colour.js";
import { type GlCounter, instrumentDrawCalls } from "./gl-counter.js";
import { pointRadius } from "./mark-size.js";
import { nearestPointOnScreen } from "./picking.js";
import { compactPlaced, type PlacedInstances } from "./placed.js";

/** One entry per release row. A row whose x and y are NaN has no position and is not drawn. */
export interface AtlasPoints {
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** An index into the palette, per row. */
  readonly category: Uint8Array;
}

export interface FocusOptions {
  /** Jump instead of moving, when the system asks for reduced motion. */
  readonly reducedMotion: boolean;
}

export interface AtlasStyle {
  /** One "#rrggbb" per category. */
  readonly palette: readonly string[];
  /** Drawn around larger points to help separate them from one another. */
  readonly outline: string;
  /** The ring around the highlighted point. */
  readonly highlight: string;
}

export interface Counters {
  /** Instances submitted to the GPU in the last frame, counted at the context. */
  readonly instances: number;
  /** Draw calls in the last frame, as three.js's renderer counts them. */
  readonly drawCalls: number;
  readonly triangles: number;
  readonly frames: number;
}

export interface FrameInfo {
  readonly counters: Counters;
  readonly camera: Camera;
}

export interface AtlasOptions {
  /** Called after every frame is drawn. */
  readonly onFrame?: (frame: FrameInfo) => void;
}

export interface FrameMeasurement {
  readonly frames: number;
  /** Median time between animation frames: what a viewer experiences. */
  readonly medianFrameMs: number;
  /** Median time to draw one frame and wait for the GPU to finish it. */
  readonly medianRenderMs: number;
  readonly counters: Counters;
}

export interface Atlas {
  setPoints(points: AtlasPoints): void;
  setStyle(style: AtlasStyle): void;
  /** Highlight one row, or none with -1. A row without a position highlights nothing. */
  setHighlight(row: number): void;
  /** Size in CSS pixels, and the device pixel ratio. */
  resize(width: number, height: number, pixelRatio: number): void;
  /** Parts of the canvas covered by panels: fitting and focusing aim at the rest. */
  setInsets(insets: Insets): void;
  insets(): Insets;
  /** The placed row within `maxPixels` of a screen position, or -1. Never a row without a position. */
  pick(sx: number, sy: number, maxPixels?: number): number;
  /** Where a row is drawn, in CSS pixels from the canvas's top left; null if it has no position. */
  project(row: number): { x: number; y: number } | null;
  /** Where a world position is drawn, in CSS pixels. */
  projectWorld(wx: number, wy: number): { x: number; y: number };
  /**
   * Bring a row into view: the engine decides how. Returns false, and leaves
   * the camera where it is, for a row without a position.
   */
  focusRow(row: number, options: FocusOptions): boolean;
  camera(): Camera;
  viewport(): Viewport;
  setCamera(camera: Camera): void;
  panBy(dx: number, dy: number): void;
  /** Zoom by a factor about a screen position, the centre by default. */
  zoomBy(factor: number, sx?: number, sy?: number): void;
  /** Show every point. */
  fit(): void;
  counters(): Counters;
  /** Draw `frames` frames back to back and time them. For measurement only. */
  measure(frames: number): Promise<FrameMeasurement>;
  dispose(): void;
}

/** Thrown when the browser cannot give a WebGL 2 context. */
export class AtlasUnavailableError extends Error {
  override readonly name = "AtlasUnavailableError";
}

const MAX_PALETTE = 16;
const PICK_RADIUS = 15;
const FIT_PADDING = 48;
// Motion explains and stays under 400 ms (plan section 3.6, rule 6).
const FOCUS_MS = 360;
// Close enough to a focused protein to see its neighbourhood, from the whole-map zoom.
const FOCUS_ZOOM_FACTOR = 6;

const VERTEX_SHADER = /* glsl */ `
precision highp float;
precision highp int;

in vec3 position;
in float aX;
in float aY;
in float aCategory;

uniform vec2 uCenter;
uniform float uZoom;
uniform vec2 uViewport;
uniform float uRadius;
uniform int uHighlight;
uniform vec3 uPalette[${MAX_PALETTE}];

out vec2 vCorner;
flat out vec3 vColour;
flat out int vHighlight;
flat out float vRadius;

void main() {
  bool highlighted = gl_InstanceID == uHighlight;
  float radius = highlighted ? 9.0 : uRadius;
  vec2 fromCentre = (vec2(aX, aY) - uCenter) * uZoom + position.xy * radius;
  // The highlighted point sits nearer the viewer, so it is drawn over its neighbours.
  gl_Position = vec4(fromCentre / (uViewport * 0.5), highlighted ? -0.5 : 0.0, 1.0);
  vCorner = position.xy;
  vColour = uPalette[int(aCategory)];
  vHighlight = highlighted ? 1 : 0;
  vRadius = radius;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;

in vec2 vCorner;
flat in vec3 vColour;
flat in int vHighlight;
flat in float vRadius;

uniform vec3 uOutline;
uniform vec3 uRing;

out vec4 outColour;

void main() {
  float d = length(vCorner) * vRadius;
  float feather = clamp(fwidth(d), 0.001, vRadius * 0.5);
  if (d >= vRadius) discard;
  float alpha = 1.0 - smoothstep(vRadius - feather, vRadius, d);
  bool highlighted = vHighlight == 1;
  // Reserve the smallest silhouettes for the category colour and retain a high-contrast focus ring.
  float rimStrength = highlighted ? 1.0 : smoothstep(2.0, 4.0, vRadius);
  float rimStart = vRadius - (highlighted ? 2.5 : 1.0);
  float rimMix = rimStrength * smoothstep(rimStart - feather * 0.5, rimStart + feather * 0.5, d);
  vec3 rim = highlighted ? uRing : uOutline;
  outColour = vec4(mix(vColour, rim, rimMix), alpha);
}
`;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return Number.NaN;
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

function colourOrThrow(value: string): [number, number, number] {
  const rgb = parseHexColour(value);
  if (rgb === null) throw new Error(`not a "#rrggbb" colour: ${JSON.stringify(value)}`);
  return rgb;
}

export function createAtlas(canvas: HTMLCanvasElement, options: AtlasOptions = {}): Atlas {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (context === null) throw new AtlasUnavailableError("WebGL 2 is not available");

  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const glCounter: GlCounter = instrumentDrawCalls(context);

  const scene = new Scene();
  // Positions are computed in the vertex shader, so three.js's camera is a formality.
  const threeCamera = new ThreeCamera();

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = 0;

  const palette = new Float32Array(MAX_PALETTE * 3);
  const uniforms = {
    uCenter: { value: [0, 0] },
    uZoom: { value: 1 },
    uViewport: { value: [1, 1] },
    uRadius: { value: 0 },
    uHighlight: { value: -1 },
    uPalette: { value: palette },
    uOutline: { value: [0, 0, 0] },
    uRing: { value: [1, 1, 1] },
  };
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let placed: PlacedInstances = compactPlaced(
    new Float32Array(),
    new Float32Array(),
    new Uint8Array(),
  );
  let bounds: Bounds | null = null;
  let fitted: Camera = { cx: 0, cy: 0, zoom: 1 };
  let insets: Insets = NO_INSETS;
  let flight = 0;
  let viewport: Viewport = { width: 1, height: 1 };
  let requestedPixelRatio = 0;
  let resizePending = false;
  let camera: Camera = { cx: 0, cy: 0, zoom: 1 };
  let limits: ZoomLimits = { min: 1e-6, max: 1e6 };
  let frames = 0;
  let last: Counters = { instances: 0, drawCalls: 0, triangles: 0, frames: 0 };
  let pending = 0;
  let disposed = false;
  // Until the reader moves the map, a resize fits everything again, so a canvas
  // measured before its styles arrived still ends up showing every point.
  let moved = false;

  function render(): void {
    // Changing bitmap dimensions clears WebGL. Resize and draw in the same
    // frame so opening a reading pane cannot expose an empty bitmap.
    if (resizePending) {
      renderer.setDrawingBufferSize(viewport.width, viewport.height, requestedPixelRatio);
      resizePending = false;
    }
    uniforms.uCenter.value = [camera.cx, camera.cy];
    uniforms.uZoom.value = camera.zoom;
    uniforms.uViewport.value = [viewport.width, viewport.height];
    uniforms.uRadius.value = pointRadius(bounds, placed.x.length, camera.zoom);
    glCounter.reset();
    renderer.render(scene, threeCamera);
    frames += 1;
    last = {
      instances: glCounter.tally.instances,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      frames,
    };
    options.onFrame?.({ counters: last, camera });
  }

  function requestRender(): void {
    if (pending !== 0 || disposed) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      if (!disposed) render();
    });
  }

  function place(next: Camera): void {
    camera = { ...next, zoom: Math.min(limits.max, Math.max(limits.min, next.zoom)) };
    requestRender();
  }

  function stopFlight(): void {
    if (flight !== 0) cancelAnimationFrame(flight);
    flight = 0;
  }

  // Only placed rows are in `placed`, so a row without a position cannot move the fit.
  function fitAll(): void {
    if (bounds) place(fitted);
    else requestRender();
  }

  function updateLimits(): void {
    fitted = bounds ? fitBoundsInside(bounds, viewport, FIT_PADDING, insets) : camera;
    limits = { min: fitted.zoom / 8, max: fitted.zoom * 64 };
  }

  const atlas: Atlas = {
    setPoints(next) {
      stopFlight();
      placed = compactPlaced(next.x, next.y, next.category);
      bounds = boundsOf(placed.x, placed.y);
      geometry.setAttribute("aX", new InstancedBufferAttribute(placed.x, 1));
      geometry.setAttribute("aY", new InstancedBufferAttribute(placed.y, 1));
      geometry.setAttribute("aCategory", new InstancedBufferAttribute(placed.category, 1));
      geometry.instanceCount = placed.x.length;
      uniforms.uHighlight.value = -1;
      updateLimits();
      atlas.fit();
    },
    setStyle(style) {
      if (style.palette.length > MAX_PALETTE) throw new Error(`at most ${MAX_PALETTE} categories`);
      palette.fill(0);
      for (const [i, c] of style.palette.entries()) palette.set(colourOrThrow(c), i * 3);
      uniforms.uOutline.value = colourOrThrow(style.outline);
      uniforms.uRing.value = colourOrThrow(style.highlight);
      requestRender();
    },
    setHighlight(row) {
      const instance = row < 0 ? -1 : (placed.instanceOfRow[row] ?? -1);
      if (uniforms.uHighlight.value === instance) return;
      uniforms.uHighlight.value = instance;
      requestRender();
    },
    resize(width, height, pixelRatio) {
      const next = { width: Math.max(1, width), height: Math.max(1, height) };
      if (
        next.width === viewport.width &&
        next.height === viewport.height &&
        pixelRatio === requestedPixelRatio
      )
        return;
      viewport = next;
      requestedPixelRatio = pixelRatio;
      resizePending = true;
      updateLimits();
      if (moved) requestRender();
      else fitAll();
    },
    setInsets(next) {
      if (
        next.left === insets.left &&
        next.top === insets.top &&
        next.right === insets.right &&
        next.bottom === insets.bottom
      )
        return;
      insets = next;
      updateLimits();
      if (moved) requestRender();
      else fitAll();
    },
    insets: () => insets,
    pick(sx, sy, maxPixels = PICK_RADIUS) {
      const instance = nearestPointOnScreen(
        camera,
        viewport,
        placed.x,
        placed.y,
        sx,
        sy,
        maxPixels,
      );
      return instance < 0 ? -1 : (placed.rowOfInstance[instance] as number);
    },
    project(row) {
      const instance = row < 0 ? -1 : (placed.instanceOfRow[row] ?? -1);
      if (instance < 0) return null;
      return atlas.projectWorld(placed.x[instance] as number, placed.y[instance] as number);
    },
    projectWorld(wx, wy) {
      const [x, y] = worldToScreen(camera, viewport, wx, wy);
      return { x, y };
    },
    focusRow(row, { reducedMotion }) {
      const instance = row < 0 ? -1 : (placed.instanceOfRow[row] ?? -1);
      if (instance < 0) return false;
      stopFlight();
      moved = true;
      const from = camera;
      const to = offsetForInsets(
        cameraOnPoint(
          from,
          placed.x[instance] as number,
          placed.y[instance] as number,
          fitted.zoom * FOCUS_ZOOM_FACTOR,
          limits,
        ),
        insets,
      );
      if (reducedMotion) {
        place(to);
        return true;
      }
      // The clock starts at the first frame, not at the call: a page busy
      // re-rendering, or a tab in the background, must not use up the motion.
      let started = Number.NaN;
      const step = (now: number) => {
        if (Number.isNaN(started)) started = now;
        const t = Math.min(1, (now - started) / FOCUS_MS);
        place(interpolateCamera(from, to, easeInOut(t)));
        flight = t < 1 && !disposed ? requestAnimationFrame(step) : 0;
      };
      flight = requestAnimationFrame(step);
      return true;
    },
    camera: () => camera,
    viewport: () => viewport,
    setCamera(next) {
      stopFlight();
      moved = true;
      place(next);
    },
    panBy(dx, dy) {
      atlas.setCamera(panByPixels(camera, dx, dy));
    },
    zoomBy(factor, sx = viewport.width / 2, sy = viewport.height / 2) {
      atlas.setCamera(zoomAt(camera, viewport, factor, sx, sy, limits));
    },
    fit() {
      stopFlight();
      moved = false;
      fitAll();
    },
    counters: () => last,
    async measure(count) {
      const gl = context;
      const pixel = new Uint8Array(4);
      const frameTimes: number[] = [];
      const renderTimes: number[] = [];
      let previous = -1;
      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          if (disposed) return resolve();
          if (previous >= 0) frameTimes.push(now - previous);
          previous = now;
          const start = performance.now();
          render();
          // Reading one pixel back waits until the GPU has finished the frame.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          renderTimes.push(performance.now() - start);
          if (renderTimes.length >= count) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      return {
        frames: renderTimes.length,
        medianFrameMs: median(frameTimes),
        medianRenderMs: median(renderTimes),
        counters: last,
      };
    },
    dispose() {
      disposed = true;
      stopFlight();
      if (pending !== 0) cancelAnimationFrame(pending);
      glCounter.restore();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
  return atlas;
}
