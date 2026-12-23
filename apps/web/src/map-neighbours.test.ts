import { describe, expect, it } from "vitest";
import { nearestDots, nearnessNote } from "./map-neighbours.js";

// Row 3 has no position on the map.
const points = {
  x: Float32Array.of(0, 1, 5, Number.NaN, 2, 9),
  y: Float32Array.of(0, 0, 0, Number.NaN, 0, 0),
};
const name = (row: number) => `P${row}`;

describe("nearestDots", () => {
  it("lists the nearest first, never the protein itself or one without a position", () => {
    expect(nearestDots(points, 0, 3)).toEqual([1, 4, 2]);
    expect(nearestDots(points, 5, 9)).toEqual([2, 4, 1, 0]);
  });

  it("has nothing to say about a protein without a position", () => {
    expect(nearestDots(points, 3, 2)).toBeNull();
    expect(nearnessNote(points, 3, [0, 1], name)).toBeNull();
  });
});

describe("nearnessNote", () => {
  it("counts, for this protein, the closest by sequence that are also its nearest dots", () => {
    expect(nearnessNote(points, 0, [5, 4, 1], name)).toBe(
      "2 of these 3 are among its 3 nearest dots on the map: P4 and P1.",
    );
    expect(nearnessNote(points, 0, [5, 2], name)).toBe(
      "None of these 2 is among its 2 nearest dots on the map.",
    );
    expect(nearnessNote(points, 0, [4, 5], name)).toBe(
      "1 of these 2 is among its 2 nearest dots on the map: P4.",
    );
    expect(nearnessNote(points, 0, [4, 1], name)).toBe(
      "All 2 are also among its 2 nearest dots on the map.",
    );
  });
});
