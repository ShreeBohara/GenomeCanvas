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
import { type MapTrace, TRACE_LIMIT, comparisonZoom, traceDistance } from "./map-shapes.js";
import { traceBatch } from "./trace-batch.js";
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
  readonly points: number;
  readonly shapes: number;
  readonly segments: number;
  readonly bufferBytes: number;
}

export interface FrameInfo {
  readonly counters: Counters;
  readonly camera: Camera;
}

export interface AtlasOptions {
  readonly beforeFrame?: (camera: Camera, viewport: Viewport) => void;
  /** Called after every frame is drawn. */
  readonly onFrame?: (frame: FrameInfo) => void;
}

export interface FrameMeasurement {
  readonly frames: number;
  /** Median time between animation frames: what a viewer experiences. */
  readonly medianFrameMs: number;
  /** Median time to draw one frame and wait for the GPU to finish it. */
  readonly medianRenderMs: number;
  /** The same, for the slowest 1% of frames: what pacing at the display's rate can hide. */
  readonly p99RenderMs: number;
  readonly maxRenderMs: number;
  readonly p99FrameMs: number;
  readonly maxFrameMs: number;
  readonly onePercentLowFps: number;
  readonly frameIntervalsMs: readonly number[];
  readonly maxDrawCalls: number;
  readonly maxBufferBytes: number;
  readonly maxSegments: number;
  readonly counters: Counters;
}

export interface Atlas {
  setPoints(points: AtlasPoints): void;
  setShapes(shapes: readonly MapTrace[]): void;
  hasShape(row: number): boolean;
  shapeRows(): ReadonlyMap<number, number>;
  compareRow(row: number): void;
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
  measure(frames: number, moving?: boolean): Promise<FrameMeasurement>;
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
  const traces = traceBatch(uniforms);
  scene.add(traces.mesh);
  let segmentsSubmitted = 0;
  let beforeSegments = 0;
  traces.mesh.onBeforeRender = () => {
    beforeSegments = glCounter.tally.instances;
  };
  traces.mesh.onAfterRender = () => {
    segmentsSubmitted = glCounter.tally.instances - beforeSegments;
  };
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let placed: PlacedInstances = compactPlaced(
    new Float32Array(),
    new Float32Array(),
    new Uint8Array(),
  );
  let points: AtlasPoints = {
    x: new Float32Array(),
    y: new Float32Array(),
    category: new Uint8Array(),
  };
  let activeShapes: readonly MapTrace[] = [];
  let shapeRows = new Map<number, number>();
  let highlight = -1;
  let pointInstance = new Int32Array(0);
  function writePoints() {
    const xs = geometry.getAttribute("aX"),
      ys = geometry.getAttribute("aY"),
      cats = geometry.getAttribute("aCategory");
    let next = 0;
    pointInstance.fill(-1);
    for (let j = 0; j < placed.x.length; j++) {
      const row = placed.rowOfInstance[j] as number;
      if (shapeRows.has(row)) continue;
      xs.setX(next, placed.x[j] as number);
      ys.setX(next, placed.y[j] as number);
      cats.setX(next, placed.category[j] as number);
      pointInstance[row] = next++;
    }
    xs.needsUpdate = true;
    ys.needsUpdate = true;
    cats.needsUpdate = true;
    geometry.instanceCount = next;
    uniforms.uHighlight.value = pointInstance[highlight] ?? -1;
  }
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
  let last: Counters = {
    instances: 0,
    drawCalls: 0,
    triangles: 0,
    frames: 0,
    points: 0,
    shapes: 0,
    segments: 0,
    bufferBytes: 0,
  };
  let pending = 0;
  let disposed = false;
  // Until the reader moves the map, a resize fits everything again, so a canvas
  // measured before its styles arrived still ends up showing every point.
  let moved = false;

  let preparingFrame = false;
  function render(): void {
    // Changing bitmap dimensions clears WebGL. Resize and draw in the same
    // frame so opening a reading pane cannot expose an empty bitmap.
    if (resizePending) {
      renderer.setDrawingBufferSize(viewport.width, viewport.height, requestedPixelRatio);
      resizePending = false;
    }
    preparingFrame = true;
    try {
      options.beforeFrame?.(camera, viewport);
    } finally {
      preparingFrame = false;
    }
    uniforms.uCenter.value = [camera.cx, camera.cy];
    uniforms.uZoom.value = camera.zoom;
    uniforms.uViewport.value = [viewport.width, viewport.height];
    uniforms.uRadius.value = pointRadius(bounds, placed.x.length, camera.zoom);
    glCounter.reset();
    segmentsSubmitted = 0;
    renderer.render(scene, threeCamera);
    frames += 1;
    last = {
      instances: glCounter.tally.instances,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      frames,
      points: glCounter.tally.instances - segmentsSubmitted,
      shapes: segmentsSubmitted ? activeShapes.length : 0,
      segments: segmentsSubmitted,
      bufferBytes:
        placed.x.byteLength +
        placed.y.byteLength +
        placed.category.byteLength +
        60 +
        traces.bytes(),
    };
    options.onFrame?.({ counters: last, camera });
  }

  function requestRender(): void {
    if (pending !== 0 || disposed || preparingFrame) return;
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
    limits = { min: fitted.zoom / 8, max: Math.max(fitted.zoom * 64, 1024) };
  }

  const atlas: Atlas = {
    setPoints(next) {
      stopFlight();
      points = next;
      activeShapes = [];
      shapeRows.clear();
      traces.set([], points);
      highlight = -1;
      traces.highlight.value = -1;
      geometry.dispose();
      placed = compactPlaced(next.x, next.y, next.category);
      bounds = boundsOf(placed.x, placed.y);
      geometry.setAttribute("aX", new InstancedBufferAttribute(placed.x.slice(), 1));
      geometry.setAttribute("aY", new InstancedBufferAttribute(placed.y.slice(), 1));
      geometry.setAttribute("aCategory", new InstancedBufferAttribute(placed.category.slice(), 1));
      pointInstance = placed.instanceOfRow.slice();
      geometry.instanceCount = placed.x.length;
      uniforms.uHighlight.value = -1;
      updateLimits();
      atlas.fit();
    },
    setShapes(shapes) {
      if (
        shapes.length === activeShapes.length &&
        shapes.every(
          (s, i) =>
            s.row === activeShapes[i]?.row &&
            s.size === activeShapes[i]?.size &&
            s.xyz === activeShapes[i]?.xyz,
        )
      )
        return;
      const unique = new Map<number, number>();
      for (const { row, xyz, size } of shapes) {
        if (
          (placed.instanceOfRow[row] ?? -1) < 0 ||
          unique.has(row) ||
          (size !== 32 && size !== 64) ||
          shapes.length > TRACE_LIMIT ||
          xyz.length < 6 ||
          xyz.length > 192 ||
          xyz.length % 3 !== 0
        )
          throw Error("Invalid map trace");
        unique.set(row, size);
      }
      activeShapes = shapes;
      shapeRows = unique;
      traces.set(shapes, points);
      writePoints();
      requestRender();
    },
    hasShape: (row) => shapeRows.has(row),
    shapeRows: () => shapeRows,
    compareRow(row) {
      if ((placed.instanceOfRow[row] ?? -1) < 0) return;
      atlas.setCamera(
        offsetForInsets(
          {
            cx: points.x[row] as number,
            cy: points.y[row] as number,
            zoom: comparisonZoom(points, row),
          },
          insets,
        ),
      );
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
      if (highlight === row) return;
      highlight = row;
      traces.highlight.value = row;
      uniforms.uHighlight.value = pointInstance[row] ?? -1;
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
      let best = -1;
      let distance = Math.min(maxPixels, 5);
      for (const s of activeShapes) {
        const at = atlas.project(s.row);
        if (
          !at ||
          Math.abs(sx - at.x) > s.size / 2 + distance ||
          Math.abs(sy - at.y) > s.size / 2 + distance
        )
          continue;
        const d = traceDistance(sx - at.x, sy - at.y, s.xyz, s.size);
        if (d <= distance) {
          best = s.row;
          distance = d;
        }
      }
      if (best >= 0) return best;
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
    async measure(count, moving = false) {
      const initial = camera;
      let maxDrawCalls = 0,
        maxBufferBytes = 0,
        maxSegments = 0;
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
          if (moving) {
            const t = (2 * Math.PI * renderTimes.length) / count;
            camera = {
              cx: initial.cx + (12 * Math.sin(t)) / initial.zoom,
              cy: initial.cy + (8 * (1 - Math.cos(t))) / initial.zoom,
              zoom: initial.zoom * (1 + 0.03 * Math.sin(t)),
            };
          }
          render();
          maxDrawCalls = Math.max(maxDrawCalls, last.drawCalls);
          maxBufferBytes = Math.max(maxBufferBytes, last.bufferBytes);
          maxSegments = Math.max(maxSegments, last.segments);
          // Reading one pixel back waits until the GPU has finished the frame.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          renderTimes.push(performance.now() - start);
          if (renderTimes.length >= count) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const slow = sorted.slice(-Math.max(1, Math.ceil(frameTimes.length * 0.01)));
      const renders = [...renderTimes].sort((a, b) => a - b);
      if (moving && !disposed) {
        camera = initial;
        requestRender();
      }
      return {
        maxDrawCalls,
        maxBufferBytes,
        maxSegments,
        frameIntervalsMs: frameTimes,
        maxFrameMs: sorted.at(-1) ?? 0,
        p99FrameMs: sorted[Math.ceil(sorted.length * 0.99) - 1] ?? 0,
        onePercentLowFps: slow.length ? (1000 * slow.length) / slow.reduce((a, b) => a + b, 0) : 0,
        frames: renderTimes.length,
        medianFrameMs: median(frameTimes),
        medianRenderMs: median(renderTimes),
        p99RenderMs: renders[Math.ceil(renders.length * 0.99) - 1] ?? 0,
        maxRenderMs: renders.at(-1) ?? 0,
        counters: last,
      };
    },
    dispose() {
      disposed = true;
      stopFlight();
      if (pending !== 0) cancelAnimationFrame(pending);
      glCounter.restore();
      traces.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
  return atlas;
}
