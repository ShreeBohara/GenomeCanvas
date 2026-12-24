import { describe, expect, it } from "vitest";
import { countRoles } from "./view-counts.js";

// Two enzymes at the left, a receptor at the right, and one without a position.
const points = {
  x: new Float32Array([-10, -9, 10, Number.NaN]),
  y: new Float32Array([0, 1, 0, Number.NaN]),
  category: new Uint8Array([1, 1, 0, 1]),
};
const whole = { cx: 0, cy: 0, zoom: 10, width: 400, height: 200 };

describe("countRoles", () => {
  it("counts every placed protein when no view is given, and none without a position", () => {
    expect(countRoles(points, 3, null)).toEqual([1, 2, 0]);
  });

  it("counts only what the window shows", () => {
    expect(countRoles(points, 3, whole)).toEqual([1, 2, 0]);
    expect(countRoles(points, 3, { ...whole, cx: 10, zoom: 20 })).toEqual([1, 0, 0]);
  });

  it("does not count a protein under a panel", () => {
    const panel = { left: 280, top: 0, right: 400, bottom: 200 };
    expect(countRoles(points, 3, whole, [panel])).toEqual([0, 2, 0]);
  });
});
