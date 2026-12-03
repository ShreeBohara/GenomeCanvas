import { describe, expect, it } from "vitest";
import { compactPlaced } from "./placed.js";

describe("compactPlaced", () => {
  it("keeps only the rows with a position, and maps rows and instances both ways", () => {
    const placed = compactPlaced(
      new Float32Array([1, Number.NaN, 3, Number.NaN]),
      new Float32Array([-1, Number.NaN, -3, Number.NaN]),
      new Uint8Array([0, 9, 2, 8]),
    );
    expect(Array.from(placed.x)).toEqual([1, 3]);
    expect(Array.from(placed.y)).toEqual([-1, -3]);
    expect(Array.from(placed.category)).toEqual([0, 2]);
    expect(Array.from(placed.rowOfInstance)).toEqual([0, 2]);
    expect(Array.from(placed.instanceOfRow)).toEqual([0, -1, 1, -1]);
  });

  it("never puts a row without a position at the origin or anywhere else", () => {
    const placed = compactPlaced(
      new Float32Array([Number.NaN, 5]),
      new Float32Array([Number.NaN, 6]),
      new Uint8Array([1, 1]),
    );
    expect(placed.x).toHaveLength(1);
    expect(Array.from(placed.x)).not.toContain(0);
  });

  it("refuses half a position", () => {
    expect(() =>
      compactPlaced(new Float32Array([Number.NaN]), new Float32Array([1]), new Uint8Array([0])),
    ).toThrow("one coordinate");
  });
});
