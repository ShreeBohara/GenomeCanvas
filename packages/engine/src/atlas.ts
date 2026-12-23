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
  cameraForRegion,
  cameraOnPoint,
  clampZoom,
  fitBoundsInside,
  type Insets,
  NO_INSETS,
  offsetForInsets,
  panByPixels,
  type Region,
  regionInView,
  screenToWorld,
  type Viewport,
  worldToScreen,
  type ZoomLimits,
  zoomAt,
} from "./camera.js";
import { parseHexColour } from "./colour.js";
import { frameLoop } from "./frame-loop.js";
import { type GlCounter, instrumentDrawCalls } from "./gl-counter.js";
import { comparisonZoom, type MapTrace, TRACE_LIMIT, traceDistance } from "./map-shapes.js";
import { pointRadius } from "./mark-size.js";
import {
  easeOut,
  FADE_MS,
  type Flight,
  flight as startFlight,
  MOVE_MS,
  type MoveOptions,
  timeline,
} from "./motion.js";
import { pickDrawnPoint } from "./picking.js";
import { compactPlaced, type PlacedInstances } from "./placed.js";
import { indexPoints, type PointIndex } from "./point-index.js";
import { blendStrengths, type RoleFilter, roleStrengths } from "./roles.js";
import { traceBatch } from "./trace-batch.js";

/** One entry per release row. A row whose x and y are NaN has no position and is not drawn. */
export interface AtlasPoints {
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** An index into the palette, per row. */
  readonly category: Uint8Array;
}

export type { MoveOptions } from "./motion.js";
/** How to bring a protein into view: the options of every programmatic move. */
export type FocusOptions = MoveOptions;

export interface AtlasStyle {
  /** One "#rrggbb" per category. */
  readonly palette: readonly string[];
  /** Drawn around larger points to help separate them from one another. */
  readonly outline: string;
  /** The ring around the highlighted point, and around the one under the pointer. */
  readonly highlight: string;
}

export interface Counters {
  /** Instances submitted to the GPU in the last frame, counted at the context. */
  readonly instances: number;
  /** Draw calls in the last frame, as three.js's renderer counts them. */
  readonly drawCalls: number;
  readonly triangles: number;
  /** Frames drawn so far. */
  readonly frames: number;
  readonly points: number;
  readonly shapes: number;
  readonly segments: number;
  readonly bufferBytes: number;
  /** Animation frames the engine has run, drawn or not: none while nothing changes. */
  readonly ticks: number;
  /** Calls the engine has made to its host: onView, onHover and onPainted. */
  readonly hostCalls: number;
  /** Times the map has been drawn again after its GPU context was lost and given back. */
  readonly restorations: number;
}

export interface AtlasOptions {
  /**
   * What is drawn moved: the camera, the viewport or the part panels cover
   * changed, or proteins began or stopped being drawn as shapes. Anything the
   * host places over the map should be placed again. Called once before the
   * frame that shows the change, however many changes it holds, and never
   * when nothing moved.
   */
  readonly onView?: (camera: Camera, viewport: Viewport) => void;
  /** The protein under the pointer changed: a row, or -1 for none. */
  readonly onHover?: (row: number) => void;
  /** The first frame with points on it has been drawn. */
  readonly onPainted?: () => void;
  /** The most device pixels per CSS pixel the drawing buffer uses: MAX_PIXEL_RATIO unless given. */
  readonly maxPixelRatio?: number;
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
  setStyle(style: AtlasStyle): void;
  /** Highlight one row, or none with -1. A row without a position highlights nothing. */
  setHighlight(row: number): void;
  /**
   * Draw every point outside the given roles faintly, or not at all, or every
   * point in full with null. Hidden points cannot be picked. A highlighted
   * point, or the one under the pointer, is always drawn in full.
   */
  setRoleFilter(filter: RoleFilter | null, options: MoveOptions): void;
  /** How strongly each role is drawn now: 1 in full, 0 not at all. */
  roleStrengths(): Float32Array;
  /**
   * Ring up to ten rows and draw every other dot at half strength, or draw
   * them all alike with null. The highlighted point keeps its full strength
   * too, and a role drawn fainter than half stays fainter. Shapes are left as
   * they are, because a reader compares them with one another.
   */
  setCompany(rows: readonly number[] | null, options: MoveOptions): void;
  /** How strongly the dots outside the company are drawn now: 1 without one. */
  restStrength(): number;
  /**
   * Size in CSS pixels, and the device pixel ratio. The drawing buffer's ratio
   * is capped: see MAX_PIXEL_RATIO and AtlasOptions.maxPixelRatio.
   */
  resize(width: number, height: number, pixelRatio: number): void;
  /** The pixel ratio the drawing buffer uses, after the cap. */
  pixelRatio(): number;
  /**
   * Parts of the canvas covered by panels: fitting and focusing aim at the rest.
   * While the whole map is shown it is fitted again, animated when options are given.
   */
  setInsets(insets: Insets, options?: MoveOptions): void;
  insets(): Insets;

  /** Where a mouse or pen is over the map, in CSS pixels; the engine finds the protein there. */
  setPointer(sx: number, sy: number): void;
  /** The pointer left the map, or began to drag it. */
  clearPointer(): void;
  /** The row under the pointer, or -1. Moves of the camera are taken into account. */
  hovered(): number;
  /**
   * The row a click at a screen position selects, by the rule hovering uses:
   * the dot drawn on top there, else the nearest visible one within
   * `maxPixels`, or -1. Never a row without a position.
   */
  pick(sx: number, sy: number, maxPixels?: number): number;
  /** Where a row is drawn, in CSS pixels from the canvas's top left; null if it has no position. */
  project(row: number): { x: number; y: number } | null;
  /** Where a world position is drawn, in CSS pixels. */
  projectWorld(wx: number, wy: number): { x: number; y: number };
  /** The map position drawn at a screen position. */
  toWorld(sx: number, sy: number): { x: number; y: number };

  /**
   * Bring a row into view: the engine decides how. Returns false, and leaves
   * the camera where it is, for a row without a position.
   */
  focusRow(row: number, options: MoveOptions): boolean;
  /** Close enough to a row to compare the shapes around it. False for a row without a position. */
  compareRow(row: number, options: MoveOptions): boolean;
  /** Show all of a region of the map, as large as it fits in the uncovered part of the viewport. */
  showRegion(region: Region, options: MoveOptions): void;
  /** The region of the map the uncovered part of the viewport shows. */
  region(): Region;
  /** Show every point; animated when options are given, at once otherwise. */
  fit(options?: MoveOptions): void;
  /** Whether the map was last asked to show every point, and nothing has moved it since. */
  showsAll(): boolean;
  /**
   * Zoom by `factor`, animated, keeping a map point where it is on screen: by
   * default the one at the centre of the uncovered area. It starts from
   * `from`, or else from where a move under way was going, or else from here.
   */
  zoomAround(
    factor: number,
    options: MoveOptions & { readonly about?: WorldPoint; readonly from?: Camera },
  ): void;
  /** Pan by screen pixels, animated, continuing from where a move under way was going. */
  moveBy(dx: number, dy: number, options: MoveOptions): void;
  /** True while the camera or the roles' strengths are changing. */
  moving(): boolean;

  camera(): Camera;
  viewport(): Viewport;
  /** Put the camera somewhere at once: the hand's moves. */
  setCamera(camera: Camera): void;
  panBy(dx: number, dy: number): void;
  /** Zoom by a factor about a screen position, the centre by default, at once. */
  zoomBy(factor: number, sx?: number, sy?: number): void;

  counters(): Counters;
  /** False while the device has taken the GPU context away. */
  hasContext(): boolean;
  /** Draw `frames` frames back to back and time them. For measurement only. */
  measure(frames: number, moving?: boolean): Promise<FrameMeasurement>;
  dispose(): void;
}

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/** Thrown when the browser cannot give a WebGL 2 context. */
export class AtlasUnavailableError extends Error {
  override readonly name = "AtlasUnavailableError";
}

/**
 * The drawing buffer never uses more device pixels per CSS pixel than this. A
 * 3× phone would otherwise fill 2.25 times the pixels of 2×, for dots the
 * compositor's upscaling barely softens (see the map engine report).
 */
export const MAX_PIXEL_RATIO = 2;

const MAX_PALETTE = 16;
const PICK_RADIUS = 15;
// The whole map's margin: 48 px on a large screen, less on a phone, where it costs the map more.
const FIT_PADDING = 48;
const FIT_PADDING_SHARE = 0.045;
// Close enough to a focused protein to see its neighbourhood, from the whole-map zoom.
const FOCUS_ZOOM_FACTOR = 6;
// The highlighted point and the one under the pointer are drawn this large, in CSS pixels.
const MARKED_RADIUS = 9;
// The company of the highlighted point: ringed too, but smaller than it.
const COMPANY_RADIUS = 7;
const COMPANY_LIMIT = 10;
const REST_STRENGTH = 0.5;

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
uniform int uHover;
uniform vec3 uPalette[${MAX_PALETTE}];
uniform float uStrength[${MAX_PALETTE}];
uniform int uCompany[${COMPANY_LIMIT}];
uniform float uRest;

out vec2 vCorner;
flat out vec3 vColour;
flat out float vRing;
flat out float vRadius;
flat out float vStrength;

void main() {
  bool highlighted = gl_InstanceID == uHighlight;
  bool hovered = gl_InstanceID == uHover;
  bool marked = highlighted || hovered;
  bool company = false;
  for (int i = 0; i < ${COMPANY_LIMIT}; i++) company = company || uCompany[i] == gl_InstanceID;
  int category = int(aCategory);
  float strength = marked || company ? 1.0 : min(uStrength[category], uRest);
  vCorner = position.xy;
  vColour = uPalette[category];
  vRing = marked ? 2.5 : company ? 1.5 : 0.0;
  vStrength = strength;
  float radius = marked ? ${MARKED_RADIUS.toFixed(1)} : company ? ${COMPANY_RADIUS.toFixed(1)} : uRadius;
  vRadius = radius;
  if (strength <= 0.0) {
    // A hidden role: every corner outside the clip volume, so nothing is drawn.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 fromCentre = (vec2(aX, aY) - uCenter) * uZoom + position.xy * radius;
  // Marked points sit nearest the viewer, the hovered one nearest of all, so
  // they are drawn over their neighbours; faint points sit behind full ones.
  float depth = hovered ? -0.6 : highlighted ? -0.5 : company ? -0.3 : strength < 1.0 ? 0.3 : 0.0;
  gl_Position = vec4(fromCentre / (uViewport * 0.5), depth, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;

in vec2 vCorner;
flat in vec3 vColour;
flat in float vRing;
flat in float vRadius;
flat in float vStrength;

uniform vec3 uOutline;
uniform vec3 uRing;

out vec4 outColour;

void main() {
  float d = length(vCorner) * vRadius;
  float feather = clamp(fwidth(d), 0.001, vRadius * 0.5);
  if (d >= vRadius) discard;
  float alpha = 1.0 - smoothstep(vRadius - feather, vRadius, d);
  bool marked = vRing > 0.0;
  // Reserve the smallest silhouettes for the category colour and retain a high-contrast focus ring.
  float rimStrength = marked ? 1.0 : smoothstep(2.0, 4.0, vRadius);
  float rimStart = vRadius - (marked ? vRing : 1.0);
  float rimMix = rimStrength * smoothstep(rimStart - feather * 0.5, rimStart + feather * 0.5, d);
  vec3 rim = marked ? uRing : uOutline;
  outColour = vec4(mix(vColour, rim, rimMix), alpha * vStrength);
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

function sameCamera(a: Camera, b: Camera): boolean {
  return a.cx === b.cx && a.cy === b.cy && a.zoom === b.zoom;
}

export function createAtlas(canvas: HTMLCanvasElement, options: AtlasOptions = {}): Atlas {
  const maxRatio = options.maxPixelRatio ?? MAX_PIXEL_RATIO;
  if (!(maxRatio > 0)) throw new Error(`not a pixel ratio: ${maxRatio}`);
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (context === null) throw new AtlasUnavailableError("WebGL 2 is not available");

  // three.js keeps every attribute's array, listens for a lost context, and
  // uploads everything again from those arrays when the context comes back.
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
  const strengths = new Float32Array(MAX_PALETTE).fill(1);
  const companyInstances = new Int32Array(COMPANY_LIMIT).fill(-1);
  const uniforms = {
    uCenter: { value: [0, 0] },
    uZoom: { value: 1 },
    uViewport: { value: [1, 1] },
    uRadius: { value: 0 },
    uHighlight: { value: -1 },
    uHover: { value: -1 },
    uPalette: { value: palette },
    uStrength: { value: strengths },
    uCompany: { value: companyInstances },
    uRest: { value: 1 },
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
  // Built when the pointer first needs it, so the first frame does not wait for it.
  let index: PointIndex | null = null;
  const pointIndex = (): PointIndex => {
    index ??= indexPoints(placed.x, placed.y);
    return index;
  };
  let points: AtlasPoints = {
    x: new Float32Array(),
    y: new Float32Array(),
    category: new Uint8Array(),
  };
  let activeShapes: readonly MapTrace[] = [];
  let shapeRows = new Map<number, number>();
  let highlight = -1;
  let hovered = -1;
  let pointer: { x: number; y: number } | null = null;
  let pointInstance = new Int32Array(0);
  let bounds: Bounds | null = null;
  let fitted: Camera = { cx: 0, cy: 0, zoom: 1 };
  let insets: Insets = NO_INSETS;
  let viewport: Viewport = { width: 1, height: 1 };
  let ratio = 0;
  let resizePending = false;
  let camera: Camera = { cx: 0, cy: 0, zoom: 1 };
  let limits: ZoomLimits = { min: 1e-6, max: 1e6 };
  let journey: Flight | null = null;
  let company: readonly number[] = [];
  let fade: {
    from: Float32Array;
    to: Float32Array;
    rest: readonly [from: number, to: number];
    progress: (now: number) => number;
  } | null = null;
  let targetStrengths: Float32Array = strengths.slice();
  let targetRest = 1;
  let frames = 0;
  let hostCalls = 0;
  let restorations = 0;
  let last: Counters = {
    instances: 0,
    drawCalls: 0,
    triangles: 0,
    frames: 0,
    points: 0,
    shapes: 0,
    segments: 0,
    bufferBytes: 0,
    ticks: 0,
    hostCalls: 0,
    restorations: 0,
  };
  // Something drawn has changed since the last frame.
  let dirty = false;
  // What is drawn has moved since the host was last told.
  let viewVersion = 0;
  let toldVersion = -1;
  // The protein under the pointer may have changed.
  let hoverStale = false;
  let painted = false;
  let lost = false;
  let disposed = false;
  let measuring = false;
  // Until the reader moves the map, a resize fits everything again, so a canvas
  // measured before its styles arrived still ends up showing every point.
  let moved = false;

  const loop = frameLoop(tick);

  function requestFrame(): void {
    dirty = true;
    if (!lost && !disposed && !measuring) loop.request();
  }

  function setView(next: Camera): void {
    const clamped = { ...next, zoom: clampZoom(next.zoom, limits) };
    if (sameCamera(clamped, camera)) return;
    camera = clamped;
    viewVersion += 1;
    hoverStale = true;
    requestFrame();
  }

  function tellView(): void {
    // The host may move what is drawn while it is told; tell it again, a few times at most.
    for (let i = 0; i < 3 && toldVersion !== viewVersion; i++) {
      toldVersion = viewVersion;
      if (options.onView) {
        hostCalls += 1;
        options.onView(camera, viewport);
      }
    }
  }

  function setHovered(row: number): void {
    if (row === hovered) return;
    hovered = row;
    uniforms.uHover.value = pointInstance[row] ?? -1;
    traces.hover.value = row;
    requestFrame();
    if (options.onHover) {
      hostCalls += 1;
      options.onHover(row);
    }
  }

  function updateHover(): void {
    hoverStale = false;
    setHovered(pointer === null ? -1 : atlas.pick(pointer.x, pointer.y));
  }

  function tick(now: number): boolean {
    if (disposed || lost) return false;
    let animating = false;
    if (journey !== null) {
      const { camera: next, arrived } = journey.step(now);
      setView(next);
      if (arrived) {
        journey = null;
        hoverStale = true;
      } else animating = true;
    }
    if (fade !== null) {
      const t = fade.progress(now);
      blendStrengths(fade.from, fade.to, t, strengths);
      const [from, to] = fade.rest;
      uniforms.uRest.value = t >= 1 ? to : from + (to - from) * Math.max(0, t);
      hoverStale = true;
      dirty = true;
      if (t >= 1) fade = null;
      else animating = true;
    }
    tellView();
    // The pointer's protein waits for a flight to land, so it does not flicker past.
    if (hoverStale && journey === null) updateHover();
    if (dirty) {
      dirty = false;
      render();
      notePainted();
    }
    return animating || dirty;
  }

  function notePainted(): void {
    if (painted || last.instances === 0) return;
    painted = true;
    if (options.onPainted) {
      hostCalls += 1;
      options.onPainted();
    }
  }

  function render(): void {
    // Changing bitmap dimensions clears WebGL. Resize and draw in the same
    // frame so opening a reading pane cannot expose an empty bitmap.
    if (resizePending) {
      renderer.setDrawingBufferSize(viewport.width, viewport.height, ratio);
      resizePending = false;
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
      ticks: loop.ticks,
      hostCalls,
      restorations,
    };
  }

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
    uniforms.uHover.value = pointInstance[hovered] ?? -1;
    writeCompany();
  }

  function writeCompany(): void {
    companyInstances.fill(-1);
    companyInstances.set(company.map((row) => pointInstance[row] ?? -1));
  }

  /** Bring the strengths to their targets, over time unless motion is reduced. */
  function fadeStrengths(move: MoveOptions): void {
    const duration = move.durationMs ?? FADE_MS;
    if (move.reducedMotion || duration <= 0) {
      fade = null;
      strengths.set(targetStrengths);
      uniforms.uRest.value = targetRest;
      hoverStale = true;
    } else {
      fade = {
        from: strengths.slice(),
        to: targetStrengths,
        rest: [uniforms.uRest.value, targetRest],
        progress: timeline(duration),
      };
    }
    requestFrame();
  }

  function stopJourney(): void {
    if (journey === null) return;
    journey = null;
    hoverStale = true;
  }

  function flyTo(target: Camera, move: MoveOptions): void {
    const to = { ...target, zoom: clampZoom(target.zoom, limits) };
    const duration = move.durationMs ?? MOVE_MS;
    if (move.reducedMotion || duration <= 0 || sameCamera(to, camera)) {
      stopJourney();
      setView(to);
      return;
    }
    // Taking over from a move under way keeps its speed instead of pausing.
    journey = startFlight(camera, to, viewport, duration, journey === null ? undefined : easeOut);
    setHovered(-1);
    requestFrame();
  }

  // Where a relative move starts from: where the camera is going, if it is moving.
  function destination(): Camera {
    return journey?.to ?? camera;
  }

  function updateLimits(): void {
    const shorter = Math.min(viewport.width, viewport.height);
    const padding = Math.min(FIT_PADDING, shorter * FIT_PADDING_SHARE);
    fitted = bounds ? fitBoundsInside(bounds, viewport, padding, insets) : camera;
    limits = { min: fitted.zoom / 8, max: Math.max(fitted.zoom * 64, 1024) };
  }

  function instanceOf(row: number): number {
    return row < 0 ? -1 : (placed.instanceOfRow[row] ?? -1);
  }

  function strengthOf(instance: number): number {
    return strengths[placed.category[instance] as number] ?? 1;
  }

  /** The dots drawn larger than the rest, the topmost first. */
  function raisedDots(): { instance: number; radius: number }[] {
    const discs = (rows: readonly number[], radius: number) =>
      rows.flatMap((row) => {
        const instance = shapeRows.has(row) ? -1 : instanceOf(row);
        return instance < 0 ? [] : [{ instance, radius }];
      });
    const ringed = discs(company, COMPANY_RADIUS).sort((a, b) => b.instance - a.instance);
    return [...discs([highlight], MARKED_RADIUS), ...ringed];
  }

  const onContextLost = () => {
    lost = true;
    loop.cancel();
  };
  const onContextRestored = () => {
    // three.js has made its GPU objects again by now; it fills them from the
    // arrays it kept, the same positions as before. Draw them once.
    lost = false;
    restorations += 1;
    resizePending = true;
    requestFrame();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  const atlas: Atlas = {
    setPoints(next) {
      stopJourney();
      fade = null;
      points = next;
      activeShapes = [];
      shapeRows.clear();
      traces.set([], points);
      highlight = -1;
      hovered = -1;
      company = [];
      companyInstances.fill(-1);
      targetRest = 1;
      uniforms.uRest.value = 1;
      traces.highlight.value = -1;
      traces.hover.value = -1;
      geometry.dispose();
      placed = compactPlaced(next.x, next.y, next.category);
      index = null;
      bounds = boundsOf(placed.x, placed.y);
      geometry.setAttribute("aX", new InstancedBufferAttribute(placed.x.slice(), 1));
      geometry.setAttribute("aY", new InstancedBufferAttribute(placed.y.slice(), 1));
      geometry.setAttribute("aCategory", new InstancedBufferAttribute(placed.category.slice(), 1));
      pointInstance = placed.instanceOfRow.slice();
      geometry.instanceCount = placed.x.length;
      uniforms.uHighlight.value = -1;
      uniforms.uHover.value = -1;
      updateLimits();
      viewVersion += 1;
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
      viewVersion += 1;
      hoverStale = true;
      requestFrame();
    },
    hasShape: (row) => shapeRows.has(row),
    shapeRows: () => shapeRows,
    setStyle(style) {
      if (style.palette.length > MAX_PALETTE) throw new Error(`at most ${MAX_PALETTE} categories`);
      palette.fill(0);
      for (const [i, c] of style.palette.entries()) palette.set(colourOrThrow(c), i * 3);
      uniforms.uOutline.value = colourOrThrow(style.outline);
      uniforms.uRing.value = colourOrThrow(style.highlight);
      requestFrame();
    },
    setHighlight(row) {
      if (highlight === row) return;
      highlight = row;
      traces.highlight.value = row;
      uniforms.uHighlight.value = pointInstance[row] ?? -1;
      // The highlighted dot is drawn larger, over its neighbours, and picked there.
      hoverStale = true;
      requestFrame();
    },
    setRoleFilter(filter, move) {
      const target = roleStrengths(filter, MAX_PALETTE);
      if (target.every((s, i) => s === targetStrengths[i])) return;
      targetStrengths = target;
      fadeStrengths(move);
    },
    roleStrengths: () => strengths.slice(),
    setCompany(rows, move) {
      const next = rows ?? [];
      if (next.length > COMPANY_LIMIT) throw new Error(`at most ${COMPANY_LIMIT} rows in company`);
      const rest = rows === null ? 1 : REST_STRENGTH;
      const same = next.length === company.length && next.every((row, i) => row === company[i]);
      if (same && rest === targetRest) return;
      company = next;
      writeCompany();
      hoverStale = true;
      if (rest === targetRest) {
        requestFrame();
        return;
      }
      targetRest = rest;
      fadeStrengths(move);
    },
    restStrength: () => uniforms.uRest.value,
    resize(width, height, pixelRatio) {
      const next = { width: Math.max(1, width), height: Math.max(1, height) };
      const capped = Math.min(pixelRatio, maxRatio);
      if (next.width === viewport.width && next.height === viewport.height && capped === ratio)
        return;
      viewport = next;
      ratio = capped;
      resizePending = true;
      updateLimits();
      viewVersion += 1;
      hoverStale = true;
      if (moved) requestFrame();
      else atlas.fit();
    },
    pixelRatio: () => ratio,
    setInsets(next, move) {
      if (
        next.left === insets.left &&
        next.top === insets.top &&
        next.right === insets.right &&
        next.bottom === insets.bottom
      )
        return;
      insets = next;
      updateLimits();
      viewVersion += 1;
      if (moved) requestFrame();
      else atlas.fit(move);
    },
    insets: () => insets,
    setPointer(sx, sy) {
      pointer = { x: sx, y: sy };
      // Answer at once, so the ring and the cursor follow the hand in the next frame.
      if (journey === null) updateHover();
      else hoverStale = true;
    },
    clearPointer() {
      pointer = null;
      hoverStale = false;
      setHovered(-1);
    },
    hovered: () => hovered,
    pick(sx, sy, maxPixels = PICK_RADIUS) {
      let best = -1;
      let distance = Math.min(maxPixels, 5);
      for (const s of activeShapes) {
        const instance = instanceOf(s.row);
        if (instance < 0 || (s.row !== highlight && strengthOf(instance) <= 0)) continue;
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
      const instance = pickDrawnPoint(
        {
          index: pointIndex(),
          camera,
          viewport,
          radius: pointRadius(bounds, placed.x.length, camera.zoom),
          raised: raisedDots(),
          strength: (i) => Math.min(strengthOf(i), uniforms.uRest.value),
          hasDisc: (i) => !shapeRows.has(placed.rowOfInstance[i] as number),
        },
        sx,
        sy,
        maxPixels,
      );
      return instance < 0 ? -1 : (placed.rowOfInstance[instance] as number);
    },
    project(row) {
      const instance = instanceOf(row);
      if (instance < 0) return null;
      return atlas.projectWorld(placed.x[instance] as number, placed.y[instance] as number);
    },
    projectWorld(wx, wy) {
      const [x, y] = worldToScreen(camera, viewport, wx, wy);
      return { x, y };
    },
    toWorld(sx, sy) {
      const [x, y] = screenToWorld(camera, viewport, sx, sy);
      return { x, y };
    },
    focusRow(row, move) {
      const instance = instanceOf(row);
      if (instance < 0) return false;
      moved = true;
      flyTo(
        offsetForInsets(
          cameraOnPoint(
            camera,
            placed.x[instance] as number,
            placed.y[instance] as number,
            fitted.zoom * FOCUS_ZOOM_FACTOR,
            limits,
          ),
          insets,
        ),
        move,
      );
      return true;
    },
    compareRow(row, move) {
      const instance = instanceOf(row);
      if (instance < 0) return false;
      moved = true;
      flyTo(
        offsetForInsets(
          {
            cx: placed.x[instance] as number,
            cy: placed.y[instance] as number,
            zoom: clampZoom(comparisonZoom(points, row), limits),
          },
          insets,
        ),
        move,
      );
      return true;
    },
    showRegion(region, move) {
      if (!(region.width > 0 && region.height > 0 && Number.isFinite(region.x + region.y)))
        throw new Error(`not a region of the map: ${JSON.stringify(region)}`);
      moved = true;
      flyTo(cameraForRegion(region, viewport, insets, limits), move);
    },
    region: () => regionInView(camera, viewport, insets),
    fit(move) {
      moved = false;
      if (bounds === null) {
        requestFrame();
        return;
      }
      if (move) flyTo(fitted, move);
      else {
        stopJourney();
        setView(fitted);
        requestFrame();
      }
    },
    showsAll: () => !moved,
    zoomAround(factor, move) {
      moved = true;
      const base = move.from ?? destination();
      const inner = {
        x: insets.left + (viewport.width - insets.left - insets.right) / 2,
        y: insets.top + (viewport.height - insets.top - insets.bottom) / 2,
      };
      const [sx, sy] =
        move.about === undefined
          ? [inner.x, inner.y]
          : worldToScreen(base, viewport, move.about.x, move.about.y);
      flyTo(zoomAt(base, viewport, factor, sx, sy, limits), move);
    },
    moveBy(dx, dy, move) {
      moved = true;
      flyTo(panByPixels(destination(), dx, dy), move);
    },
    moving: () => journey !== null || fade !== null,
    camera: () => camera,
    viewport: () => viewport,
    setCamera(next) {
      stopJourney();
      moved = true;
      setView(next);
    },
    panBy(dx, dy) {
      atlas.setCamera(panByPixels(camera, dx, dy));
    },
    zoomBy(factor, sx = viewport.width / 2, sy = viewport.height / 2) {
      atlas.setCamera(zoomAt(camera, viewport, factor, sx, sy, limits));
    },
    counters: () => ({ ...last, ticks: loop.ticks, hostCalls, restorations }),
    hasContext: () => !lost,
    async measure(count, movingPath = false) {
      const initial = camera;
      measuring = true;
      loop.cancel();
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
          if (movingPath) {
            const t = (2 * Math.PI * renderTimes.length) / count;
            camera = {
              cx: initial.cx + (12 * Math.sin(t)) / initial.zoom,
              cy: initial.cy + (8 * (1 - Math.cos(t))) / initial.zoom,
              zoom: initial.zoom * (1 + 0.03 * Math.sin(t)),
            };
            viewVersion += 1;
            // A moving frame includes what the host does to follow it.
            tellView();
          }
          render();
          // A measured frame is on screen like any other, and the host waits for the first.
          notePainted();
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
      measuring = false;
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const slow = sorted.slice(-Math.max(1, Math.ceil(frameTimes.length * 0.01)));
      const renders = [...renderTimes].sort((a, b) => a - b);
      if (movingPath && !disposed) {
        camera = initial;
        viewVersion += 1;
        hoverStale = true;
      }
      requestFrame();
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
        counters: atlas.counters(),
      };
    },
    dispose() {
      disposed = true;
      pointer = null;
      journey = null;
      fade = null;
      loop.cancel();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      glCounter.restore();
      traces.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
  return atlas;
}
