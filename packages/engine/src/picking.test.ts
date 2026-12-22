import { describe, expect, it } from "vitest";
import { worldToScreen } from "./camera.js";
import { type DrawnPoints, nearestPoint, nearestPointOnScreen, pickDrawnPoint } from "./picking.js";
import { indexPoints } from "./point-index.js";

const xs = new Float32Array([0, 10, 10.5, -4]);
const ys = new Float32Array([0, 0, 0.2, 3]);

describe("nearestPoint", () => {
  it("finds the nearest point, not the first one in range", () => {
    expect(nearestPoint(xs, ys, 10.4, 0.1, 5)).toBe(2);
    expect(nearestPoint(xs, ys, 9.9, 0, 5)).toBe(1);
  });

  it("returns -1 when nothing is within reach", () => {
    expect(nearestPoint(xs, ys, 5, 20, 1)).toBe(-1);
  });

  it("breaks ties toward the lower index", () => {
    expect(nearestPoint([1, -1], [0, 0], 0, 0, 5)).toBe(0);
  });

  it("returns -1 for no points", () => {
    expect(nearestPoint([], [], 0, 0, 5)).toBe(-1);
  });
});

describe("nearestPointOnScreen", () => {
  const camera = { cx: 3, cy: 1, zoom: 40 };
  const viewport = { width: 640, height: 480 };

  it("picks the point drawn under the pointer", () => {
    const [sx, sy] = worldToScreen(camera, viewport, -4, 3);
    expect(nearestPointOnScreen(camera, viewport, xs, ys, sx + 3, sy - 2, 8)).toBe(3);
  });

  it("measures reach in screen pixels, so it shrinks in world units as you zoom in", () => {
    const [sx, sy] = worldToScreen(camera, viewport, -4, 3);
    expect(nearestPointOnScreen(camera, viewport, xs, ys, sx + 12, sy, 8)).toBe(-1);
    expect(
      nearestPointOnScreen(
        { ...camera, zoom: 4 },
        viewport,
        xs,
        ys,
        320 + (-4 - 3) * 4 + 12,
        240 - 2 * 4,
        16,
      ),
    ).toBe(3);
  });
});

describe("pickDrawnPoint", () => {
  const camera = { cx: 0, cy: 0, zoom: 1 };
  const viewport = { width: 400, height: 400 };
  // Screen positions, as world positions at zoom 1 with the origin at (200, 200).
  const drawn = (
    at: readonly (readonly [number, number])[],
    overrides: Partial<DrawnPoints> = {},
  ): DrawnPoints => ({
    index: indexPoints(
      at.map(([x]) => x - 200),
      at.map(([, y]) => 200 - y),
    ),
    camera,
    viewport,
    radius: 5,
    raised: [],
    strength: () => 1,
    hasDisc: () => true,
    ...overrides,
  });

  it("chooses the dot drawn on top under the pointer, not the nearest centre", () => {
    // The second dot is drawn over the first; at (101, 100) the first's centre
    // is nearer, but the reader sees the second.
    const points = drawn([
      [100, 100],
      [104, 100],
    ]);
    expect(pickDrawnPoint(points, 101, 100, 15)).toBe(1);
    // Beyond the second's disc, only the first is drawn there.
    expect(pickDrawnPoint(points, 98, 100, 15)).toBe(0);
  });

  it("draws a dot in full over a faint one, and never chooses a hidden one", () => {
    const at = [
      [100, 100],
      [102, 100],
    ] as const;
    expect(pickDrawnPoint(drawn(at, { strength: (i) => (i === 1 ? 0.2 : 1) }), 101, 100, 15)).toBe(
      0,
    );
    const hidden = drawn(at, { strength: (i) => (i === 0 ? 0 : 1) });
    expect(pickDrawnPoint(hidden, 99, 100, 15)).toBe(1);
    const none = drawn(at, { strength: () => 0 });
    expect(pickDrawnPoint(none, 101, 100, 15)).toBe(-1);
  });

  it("gives the highlighted dot its larger disc, over every other", () => {
    const points = drawn(
      [
        [100, 100],
        [108, 100],
      ],
      { raised: [{ instance: 0, radius: 9 }] },
    );
    expect(pickDrawnPoint(points, 107.5, 100, 15)).toBe(0);
    expect(pickDrawnPoint(points, 110, 100, 15)).toBe(1);
  });

  it("passes over a protein drawn as a shape, which has no disc", () => {
    const points = drawn(
      [
        [100, 100],
        [103, 100],
      ],
      { hasDisc: (i) => i !== 1 },
    );
    expect(pickDrawnPoint(points, 102, 100, 15)).toBe(0);
  });

  it("beside every dot, takes the nearest one within reach", () => {
    const points = drawn([
      [100, 100],
      [140, 100],
    ]);
    expect(pickDrawnPoint(points, 112, 100, 15)).toBe(0);
    expect(pickDrawnPoint(points, 120, 100, 15)).toBe(-1);
    expect(pickDrawnPoint(points, 120, 100, 25)).toBe(0);
  });
});
