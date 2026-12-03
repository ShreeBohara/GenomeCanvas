import { describe, expect, it } from "vitest";
import { traceDistance, visibleTraceRows } from "./map-shapes.js";
describe("screen-space protein backbones", () => {
  const points = {
    x: new Float32Array([-48.67607, -48.53816, -48.477196, NaN]),
    y: new Float32Array([47.94766, 48.043293, 47.93908, NaN]),
    category: new Uint8Array(4),
  };
  const viewport = { width: 375, height: 240 };
  it("separates the deposited map positions for p53, RELA and RELB only at readable zoom", () => {
    const rows = (zoom: number) =>
      visibleTraceRows(points, { cx: -48.67607, cy: 47.94766, zoom }, viewport);
    expect(rows(43.37)).toEqual([]);
    expect(rows(300)).toEqual([{ row: 0, size: 32 }]);
    expect(rows(360)).toEqual([0, 1, 2].map((row) => ({ row, size: 32 })));
    expect(rows(720)).toEqual([0, 1, 2].map((row) => ({ row, size: 64 })));
  });
  it("allows a neighbouring dot just outside the view to suppress a visible outline", () => {
    expect(
      visibleTraceRows(
        { x: new Float32Array([0.47, 0.5]), y: new Float32Array(2), category: new Uint8Array(2) },
        { cx: 0, cy: 0, zoom: 400 },
        viewport,
      ),
    ).toEqual([]);
  });
  it("picks the projected residue sequence with Y up, including its farthest corners", () => {
    const xyz = new Int8Array([-127, -127, 1, 127, 127, 1]);
    expect(traceDistance(16, -16, xyz)).toBe(0);
    expect(traceDistance(16, 16, xyz)).toBeGreaterThan(20);
  });
});
