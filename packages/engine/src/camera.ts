// The flat map's camera, as plain values and pure functions so it can be tested
// without a GPU. World y points up; screen y points down, as in the DOM.

export interface Camera {
  /** The world position at the centre of the viewport. */
  readonly cx: number;
  readonly cy: number;
  /** CSS pixels per world unit. */
  readonly zoom: number;
}

export interface Viewport {
  /** In CSS pixels. */
  readonly width: number;
  readonly height: number;
}

export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface ZoomLimits {
  readonly min: number;
  readonly max: number;
}

export function worldToScreen(
  camera: Camera,
  viewport: Viewport,
  wx: number,
  wy: number,
): [number, number] {
  return [
    (wx - camera.cx) * camera.zoom + viewport.width / 2,
    viewport.height / 2 - (wy - camera.cy) * camera.zoom,
  ];
}

export function screenToWorld(
  camera: Camera,
  viewport: Viewport,
  sx: number,
  sy: number,
): [number, number] {
  return [
    camera.cx + (sx - viewport.width / 2) / camera.zoom,
    camera.cy - (sy - viewport.height / 2) / camera.zoom,
  ];
}

/** Move the map with the pointer: content follows a drag of (dx, dy) screen pixels. */
export function panByPixels(camera: Camera, dx: number, dy: number): Camera {
  return { cx: camera.cx - dx / camera.zoom, cy: camera.cy + dy / camera.zoom, zoom: camera.zoom };
}

export function clampZoom(zoom: number, limits: ZoomLimits): number {
  return Math.min(limits.max, Math.max(limits.min, zoom));
}

/** Zoom by `factor` while the world point under (sx, sy) stays under it. */
export function zoomAt(
  camera: Camera,
  viewport: Viewport,
  factor: number,
  sx: number,
  sy: number,
  limits: ZoomLimits,
): Camera {
  const zoom = clampZoom(camera.zoom * factor, limits);
  const [wx, wy] = screenToWorld(camera, viewport, sx, sy);
  return {
    cx: wx - (sx - viewport.width / 2) / zoom,
    cy: wy + (sy - viewport.height / 2) / zoom,
    zoom,
  };
}

export function boundsOf(xs: ArrayLike<number>, ys: ArrayLike<number>): Bounds | null {
  if (xs.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] as number;
    const y = ys[i] as number;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** The camera that shows all of `bounds` with up to `padding` CSS pixels to spare on every side. */
export function fitBounds(bounds: Bounds, viewport: Viewport, padding: number): Camera {
  // The margin can use at most a quarter of either dimension on a short canvas.
  const usableW = Math.max(1, viewport.width - 2 * padding, viewport.width * 0.75);
  const usableH = Math.max(1, viewport.height - 2 * padding, viewport.height * 0.75);
  // A single point, or points on one line, still need a finite zoom.
  const spanX = Math.max(bounds.maxX - bounds.minX, 1e-6);
  const spanY = Math.max(bounds.maxY - bounds.minY, 1e-6);
  return {
    cx: (bounds.minX + bounds.maxX) / 2,
    cy: (bounds.minY + bounds.maxY) / 2,
    zoom: Math.min(usableW / spanX, usableH / spanY),
  };
}

/** Ease in and out, from 0 to 1: the camera starts and stops gently. */
export function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

/**
 * The camera a share `t` of the way from `a` to `b`. Zoom is interpolated in
 * its logarithm, so a zoom of eight times feels like three equal doublings.
 */
export function interpolateCamera(a: Camera, b: Camera, t: number): Camera {
  const c = Math.min(1, Math.max(0, t));
  // Land exactly on the target: the logarithm's round trip can miss it in the last bit.
  if (c === 1) return b;
  return {
    cx: a.cx + (b.cx - a.cx) * c,
    cy: a.cy + (b.cy - a.cy) * c,
    zoom: Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * c),
  };
}

/**
 * Where the camera goes to show one point: centred on it, and close enough to
 * see its neighbours, never further out than it already is.
 */
export function cameraOnPoint(
  current: Camera,
  wx: number,
  wy: number,
  closeZoom: number,
  limits: ZoomLimits,
): Camera {
  return { cx: wx, cy: wy, zoom: clampZoom(Math.max(current.zoom, closeZoom), limits) };
}

/** CSS pixels of the viewport covered by panels, which the map's content should avoid. */
export interface Insets {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const NO_INSETS: Insets = { left: 0, top: 0, right: 0, bottom: 0 };

/**
 * Shift a camera so that what it would show at the viewport's centre appears
 * at the centre of the part the insets leave uncovered.
 */
export function offsetForInsets(camera: Camera, insets: Insets): Camera {
  return {
    cx: camera.cx - (insets.left - insets.right) / 2 / camera.zoom,
    cy: camera.cy + (insets.top - insets.bottom) / 2 / camera.zoom,
    zoom: camera.zoom,
  };
}

/** The camera that shows all of `bounds` inside the uncovered part of the viewport. */
export function fitBoundsInside(
  bounds: Bounds,
  viewport: Viewport,
  padding: number,
  insets: Insets,
): Camera {
  return offsetForInsets(fitBounds(bounds, uncovered(viewport, insets), padding), insets);
}

function uncovered(viewport: Viewport, insets: Insets): Viewport {
  return {
    width: Math.max(1, viewport.width - insets.left - insets.right),
    height: Math.max(1, viewport.height - insets.top - insets.bottom),
  };
}

/** A part of the map: its centre and its extent, in map units. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The part of the map shown in the area the insets leave uncovered. */
export function regionInView(camera: Camera, viewport: Viewport, insets: Insets): Region {
  const inner = uncovered(viewport, insets);
  const [x, y] = screenToWorld(
    camera,
    viewport,
    insets.left + inner.width / 2,
    insets.top + inner.height / 2,
  );
  return { x, y, width: inner.width / camera.zoom, height: inner.height / camera.zoom };
}

/**
 * The camera that shows all of `region`, as large as it fits, centred in the
 * area the insets leave uncovered. On a screen of another shape the same
 * region shows more of the map along one axis, never less along either.
 */
export function cameraForRegion(
  region: Region,
  viewport: Viewport,
  insets: Insets,
  limits: ZoomLimits,
): Camera {
  const inner = uncovered(viewport, insets);
  const zoom = clampZoom(
    Math.min(inner.width / region.width, inner.height / region.height),
    limits,
  );
  return offsetForInsets({ cx: region.x, cy: region.y, zoom }, insets);
}

const RHO = Math.SQRT2;

/**
 * How the camera travels from `a` to `b`, as a function of progress from 0 to 1
 * that starts exactly at `a` and ends exactly at `b`.
 *
 * A move that is mostly a zoom turns about the one map point that is at the
 * same place on screen before and after, so a zoom about the pointer or the
 * centre keeps that point still and a focused protein never drifts outward on
 * its way in. A short pan at one zoom, such as an arrow key's, slides straight.
 * A longer move, or one whose still point is far off screen, follows van Wijk
 * and Nuij's path ("Smooth and efficient zooming and panning", 2003), which
 * zooms out just enough to keep the journey legible.
 */
export function cameraPath(a: Camera, b: Camera, viewport: Viewport): (t: number) => Camera {
  const span = (t: number, inner: (t: number) => Camera) => (t <= 0 ? a : t >= 1 ? b : inner(t));
  if (a.cx === b.cx && a.cy === b.cy && a.zoom === b.zoom) return () => b;
  const ratio = Math.log(b.zoom / a.zoom);
  if (Math.abs(ratio) > 1e-9) {
    // The fixed point of the change: (p - a.c) * a.zoom === (p - b.c) * b.zoom on both axes.
    const px = (a.cx * a.zoom - b.cx * b.zoom) / (a.zoom - b.zoom);
    const py = (a.cy * a.zoom - b.cy * b.zoom) / (a.zoom - b.zoom);
    const [sx, sy] = worldToScreen(a, viewport, px, py);
    const near =
      sx >= -viewport.width / 2 &&
      sx <= viewport.width * 1.5 &&
      sy >= -viewport.height / 2 &&
      sy <= viewport.height * 1.5;
    if (near)
      return (t) =>
        span(t, (c) => {
          const zoom = a.zoom * Math.exp(ratio * c);
          const scale = a.zoom / zoom;
          return { cx: px - (px - a.cx) * scale, cy: py - (py - a.cy) * scale, zoom };
        });
  }
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  // A step to a place already on screen, at the same zoom, slides straight there.
  if (a.zoom === b.zoom && Math.hypot(dx, dy) * a.zoom <= Math.max(viewport.width, viewport.height))
    return (t) => span(t, (c) => ({ cx: a.cx + c * dx, cy: a.cy + c * dy, zoom: a.zoom }));
  const w0 = viewport.width / a.zoom;
  const w1 = viewport.width / b.zoom;
  const d2 = dx * dx + dy * dy;
  const d1 = Math.sqrt(d2);
  if (d1 <= 1e-12 * Math.min(w0, w1)) {
    const s = Math.log(w1 / w0) / RHO;
    return (t) =>
      span(t, (c) => ({
        cx: a.cx + c * dx,
        cy: a.cy + c * dy,
        zoom: viewport.width / (w0 * Math.exp(RHO * c * s)),
      }));
  }
  const rho2 = RHO * RHO;
  const rho4 = rho2 * rho2;
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const s = (r1 - r0) / RHO;
  const coshR0 = Math.cosh(r0);
  return (t) =>
    span(t, (c) => {
      const at = RHO * c * s + r0;
      const u = (w0 / (rho2 * d1)) * (coshR0 * Math.tanh(at) - Math.sinh(r0));
      const w = (w0 * coshR0) / Math.cosh(at);
      return { cx: a.cx + u * dx, cy: a.cy + u * dy, zoom: viewport.width / w };
    });
}
