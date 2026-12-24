import { describe, expect, it } from "vitest";
import {
  boundsOf,
  type Camera,
  cameraForRegion,
  cameraPath,
  fitBounds,
  fitBoundsInside,
  NO_INSETS,
  panByPixels,
  regionInView,
  screenToWorld,
  type Viewport,
  worldToScreen,
  zoomAt,
} from "./camera.js";

const viewport: Viewport = { width: 800, height: 600 };
const camera: Camera = { cx: 2, cy: -1, zoom: 50 };
const limits = { min: 1, max: 1000 };

describe("camera transforms", () => {
  it("puts the camera centre at the middle of the viewport", () => {
    expect(worldToScreen(camera, viewport, 2, -1)).toEqual([400, 300]);
  });

  it("points world y up and screen y down", () => {
    const [sx, sy] = worldToScreen(camera, viewport, 3, 0);
    expect(sx).toBe(450);
    expect(sy).toBe(250);
  });

  it("inverts exactly", () => {
    for (const [wx, wy] of [
      [0, 0],
      [-7.25, 3.5],
      [12, -9],
    ] as const) {
      const [sx, sy] = worldToScreen(camera, viewport, wx, wy);
      const [bx, by] = screenToWorld(camera, viewport, sx, sy);
      expect(bx).toBeCloseTo(wx, 10);
      expect(by).toBeCloseTo(wy, 10);
    }
  });

  it("makes content follow a drag", () => {
    const before = worldToScreen(camera, viewport, 5, 5);
    const moved = panByPixels(camera, 30, -20);
    const after = worldToScreen(moved, viewport, 5, 5);
    expect(after[0] - before[0]).toBeCloseTo(30, 10);
    expect(after[1] - before[1]).toBeCloseTo(-20, 10);
  });

  it("keeps the point under the cursor fixed while zooming", () => {
    const cursor = [610, 140] as const;
    const before = screenToWorld(camera, viewport, ...cursor);
    const zoomed = zoomAt(camera, viewport, 1.7, ...cursor, limits);
    expect(zoomed.zoom).toBeCloseTo(85, 10);
    const after = screenToWorld(zoomed, viewport, ...cursor);
    expect(after[0]).toBeCloseTo(before[0], 10);
    expect(after[1]).toBeCloseTo(before[1], 10);
  });

  it("stops zooming at the limits", () => {
    expect(zoomAt(camera, viewport, 1e9, 0, 0, limits).zoom).toBe(1000);
    expect(zoomAt(camera, viewport, 1e-9, 0, 0, limits).zoom).toBe(1);
  });
});

describe("fitting", () => {
  it("finds the bounds of a set of points", () => {
    expect(boundsOf([1, -3, 2], [0, 5, -4])).toEqual({ minX: -3, minY: -4, maxX: 2, maxY: 5 });
    expect(boundsOf([], [])).toBeNull();
  });

  it("shows every point inside the padding", () => {
    const xs = [-9.7, 9.1, 0];
    const ys = [-11.8, 11.5, 2];
    const bounds = boundsOf(xs, ys);
    if (bounds === null) throw new Error("no bounds");
    const fitted = fitBounds(bounds, viewport, 40);
    for (let i = 0; i < xs.length; i++) {
      const [sx, sy] = worldToScreen(fitted, viewport, xs[i] as number, ys[i] as number);
      expect(sx).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(sx).toBeLessThanOrEqual(760 + 1e-9);
      expect(sy).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(sy).toBeLessThanOrEqual(560 + 1e-9);
    }
    // The taller extent is the one that fills the space.
    expect(fitted.zoom).toBeCloseTo(520 / 23.3, 10);
  });

  it("gives a single point a finite zoom", () => {
    const fitted = fitBounds({ minX: 1, minY: 1, maxX: 1, maxY: 1 }, viewport, 10);
    expect(Number.isFinite(fitted.zoom)).toBe(true);
    expect(fitted.cx).toBe(1);
  });
});

describe("moving the camera to a focused point", () => {
  it("interpolates position linearly and zoom in its logarithm", async () => {
    const { interpolateCamera, easeInOut } = await import("./camera.js");
    const a = { cx: 0, cy: 0, zoom: 1 };
    const b = { cx: 10, cy: -4, zoom: 16 };
    expect(interpolateCamera(a, b, 0)).toEqual(a);
    expect(interpolateCamera(a, b, 1)).toEqual(b);
    const half = interpolateCamera(a, b, 0.5);
    expect(half.cx).toBe(5);
    expect(half.zoom).toBeCloseTo(4, 10);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBe(0.5);
  });

  it("centres on the point and never zooms out to do it", async () => {
    const { cameraOnPoint } = await import("./camera.js");
    const limits = { min: 0.1, max: 100 };
    expect(cameraOnPoint({ cx: 0, cy: 0, zoom: 2 }, 3, 4, 12, limits)).toEqual({
      cx: 3,
      cy: 4,
      zoom: 12,
    });
    expect(cameraOnPoint({ cx: 0, cy: 0, zoom: 50 }, 3, 4, 12, limits).zoom).toBe(50);
    expect(cameraOnPoint({ cx: 0, cy: 0, zoom: 2 }, 3, 4, 500, limits).zoom).toBe(100);
  });
});

describe("fitting around a panel", () => {
  it("keeps the full fit margin on a desktop canvas", () => {
    const fitted = fitBounds({ minX: -1, minY: -1, maxX: 1, maxY: 1 }, viewport, 48);
    expect(fitted).toEqual({ cx: 0, cy: 0, zoom: 252 });
    expect(worldToScreen(fitted, viewport, 0, 1)[1]).toBe(48);
  });

  it("leaves most of a short canvas available after insets and margins", () => {
    const short = { width: 375, height: 66 };
    const insets = { left: 40, top: 3, right: 20, bottom: 3 };
    const fitted = fitBoundsInside({ minX: -1, minY: -1, maxX: 1, maxY: 1 }, short, 48, insets);
    expect(worldToScreen(fitted, short, -1, 1)).toEqual([175, 10.5]);
    expect(worldToScreen(fitted, short, 1, -1)).toEqual([220, 55.5]);
  });

  it("fits the bounds into the uncovered part and centres them there", async () => {
    const { fitBoundsInside, worldToScreen } = await import("./camera.js");
    const viewport = { width: 1000, height: 500 };
    const insets = { left: 400, top: 0, right: 0, bottom: 0 };
    const camera = fitBoundsInside({ minX: -1, minY: -1, maxX: 1, maxY: 1 }, viewport, 0, insets);
    expect(camera.zoom).toBe(250);
    const [sx, sy] = worldToScreen(camera, viewport, 0, 0);
    expect(sx).toBeCloseTo(700, 9);
    expect(sy).toBeCloseTo(250, 9);
    const [left] = worldToScreen(camera, viewport, -1, 0);
    expect(left).toBeCloseTo(450, 9);
  });

  it("moves content down for a panel across the top", async () => {
    const { fitBoundsInside, worldToScreen } = await import("./camera.js");
    const camera = fitBoundsInside(
      { minX: -1, minY: -1, maxX: 1, maxY: 1 },
      { width: 400, height: 800 },
      0,
      { left: 0, top: 400, right: 0, bottom: 0 },
    );
    expect(worldToScreen(camera, { width: 400, height: 800 }, 0, 0)[1]).toBeCloseTo(600, 9);
  });
});

describe("regions of the map", () => {
  const region = { x: 1.5, y: -2, width: 12, height: 5 };
  const panel = { left: 320, top: 0, right: 0, bottom: 0 };
  const screens: [string, Viewport, typeof panel][] = [
    ["a laptop with a panel", { width: 1440, height: 900 }, panel],
    ["a phone", { width: 375, height: 812 }, { left: 0, top: 0, right: 0, bottom: 260 }],
    ["a square without panels", { width: 600, height: 600 }, NO_INSETS],
  ];

  for (const [name, screen, insets] of screens)
    it(`shows all of a region, centred and as large as it fits, on ${name}`, () => {
      const shown = regionInView(cameraForRegion(region, screen, insets, limits), screen, insets);
      expect(shown.x).toBeCloseTo(region.x, 9);
      expect(shown.y).toBeCloseTo(region.y, 9);
      expect(shown.width).toBeGreaterThanOrEqual(region.width - 1e-9);
      expect(shown.height).toBeGreaterThanOrEqual(region.height - 1e-9);
      // It fills the uncovered area along one axis: nothing larger would fit.
      const fill = Math.min(shown.width - region.width, shown.height - region.height);
      expect(Math.abs(fill)).toBeLessThan(1e-9);
    });

  it("reports the region its own camera shows, so the two round-trip", () => {
    const shown = regionInView(camera, viewport, panel);
    const again = regionInView(cameraForRegion(shown, viewport, panel, limits), viewport, panel);
    for (const key of ["x", "y", "width", "height"] as const)
      expect(again[key]).toBeCloseTo(shown[key], 9);
  });

  it("shows more than a region too small for the closest zoom, never less", () => {
    const tiny = { x: 0, y: 0, width: 0.01, height: 0.01 };
    const shown = regionInView(
      cameraForRegion(tiny, viewport, NO_INSETS, limits),
      viewport,
      NO_INSETS,
    );
    expect(shown.width).toBeCloseTo(viewport.width / limits.max, 9);
  });
});

describe("the camera's path", () => {
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);

  it("starts exactly at the first camera and ends exactly at the second", () => {
    const a: Camera = { cx: 0.1, cy: 0.2, zoom: 3 };
    for (const b of [
      { cx: 0.1, cy: 0.2, zoom: 17 },
      { cx: 40, cy: -12, zoom: 3 },
      { cx: 7.7, cy: 1.3, zoom: 90 },
    ]) {
      const path = cameraPath(a, b, viewport);
      expect(path(0)).toBe(a);
      expect(path(1)).toBe(b);
      expect(path(-1)).toBe(a);
      expect(path(2)).toBe(b);
    }
  });

  it("keeps the map point it zooms about still on screen the whole way", () => {
    const b = zoomAt(camera, viewport, 6, 610, 140, limits);
    const [wx, wy] = screenToWorld(camera, viewport, 610, 140);
    const path = cameraPath(camera, b, viewport);
    for (const t of steps) {
      const [sx, sy] = worldToScreen(path(t), viewport, wx, wy);
      expect(sx).toBeCloseTo(610, 6);
      expect(sy).toBeCloseTo(140, 6);
    }
  });

  it("slides straight for a short pan at one zoom, as an arrow key asks for", () => {
    const b = panByPixels(camera, -80, 30);
    const path = cameraPath(camera, b, viewport);
    for (const t of steps) {
      const at = path(t);
      expect(at.zoom).toBe(camera.zoom);
      // On the straight line between the two centres.
      const along = (at.cx - camera.cx) / (b.cx - camera.cx);
      expect(at.cy - camera.cy).toBeCloseTo(along * (b.cy - camera.cy), 12);
    }
  });

  it("zooms out on a long pan, to keep the journey in sight, and moves smoothly", () => {
    const a: Camera = { cx: 0, cy: 0, zoom: 100 };
    const b: Camera = { cx: 60, cy: 25, zoom: 100 };
    const path = cameraPath(a, b, viewport);
    const middle = path(0.5);
    expect(middle.zoom).toBeLessThan(a.zoom / 2);
    let previous = path(0);
    for (const t of steps.slice(1)) {
      const next = path(t);
      // No jumps: in screen pixels at the smaller zoom, no step crosses the screen.
      const zoom = Math.min(previous.zoom, next.zoom);
      expect(Math.hypot(next.cx - previous.cx, next.cy - previous.cy) * zoom).toBeLessThan(
        viewport.width,
      );
      previous = next;
    }
  });
});
