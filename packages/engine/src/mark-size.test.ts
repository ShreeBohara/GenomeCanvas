import { describe, expect, it } from "vitest";
import { fitBoundsInside } from "./camera.js";
import { pointRadius } from "./mark-size.js";

const bounds = { minX: 0, minY: 0, maxX: 90, maxY: 100 };
const desktop = fitBoundsInside(bounds, { width: 1440, height: 900 }, 48, {
  left: 0,
  top: 0,
  right: 360,
  bottom: 0,
});
const phone = fitBoundsInside(bounds, { width: 375, height: 812 }, 48, {
  left: 0,
  top: 100,
  right: 0,
  bottom: 230,
});

describe("pointRadius", () => {
  it("makes dense marks smaller in a fitted view, especially on a phone", () => {
    const desktopRadius = pointRadius(bounds, 20_324, desktop.zoom);
    const phoneRadius = pointRadius(bounds, 20_324, phone.zoom);

    expect(desktopRadius).toBeGreaterThan(1);
    expect(desktopRadius).toBeLessThan(2);
    expect(phoneRadius).toBeLessThan(desktopRadius);
  });

  it("keeps the sparse sample legible at the same fitted zooms", () => {
    expect(pointRadius(bounds, 195, desktop.zoom)).toBe(5);
    expect(pointRadius(bounds, 195, phone.zoom)).toBeGreaterThan(4.5);
  });

  it("makes marks grow as neighbours separate, with bounded sizes", () => {
    const fitted = pointRadius(bounds, 20_324, desktop.zoom);
    expect(pointRadius(bounds, 20_324, desktop.zoom / 8)).toBe(0.85);
    expect(pointRadius(bounds, 20_324, desktop.zoom * 2)).toBeCloseTo(fitted * 2);
    expect(pointRadius(bounds, 20_324, desktop.zoom * 64)).toBe(5);
  });

  it("keeps a lone point legible and coincident points bounded", () => {
    const point = { minX: 3, minY: 4, maxX: 3, maxY: 4 };
    expect(pointRadius(null, 0, 1)).toBe(5);
    expect(pointRadius(point, 1, 1)).toBe(5);
    expect(pointRadius(point, 2, 1)).toBe(0.85);
  });
});
