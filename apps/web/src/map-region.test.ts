import { describe, expect, it } from "vitest";
import { mapExtent, readRegion, regionOfRows, regionText } from "./map-region.js";

const points = {
  x: Float32Array.of(-10, 30, Number.NaN, 4, 5, 6),
  y: Float32Array.of(0, 20, Number.NaN, 8, 9, 10),
};

describe("a region in the address", () => {
  it("is read back as it was written, to a thousandth of a unit", () => {
    const region = { x: 12.34567, y: -3, width: 20.1, height: 0.5 };
    const text = regionText(region, "1a2b3c4d");
    expect(text).toBe("12.346,-3,20.1,0.5,1a2b3c4d");
    expect(readRegion(text)).toEqual({
      region: { x: 12.346, y: -3, width: 20.1, height: 0.5 },
      layout: "1a2b3c4d",
    });
  });

  it("names no part of the map when it is not four numbers and a mark", () => {
    for (const text of ["", "1,2,3,4", "1,2,3,4,5,6", "a,b,c,d,e", ",,,,"])
      expect(Object.values(readRegion(text).region).some(Number.isNaN)).toBe(true);
  });
});

describe("the map's extent", () => {
  it("holds every placed protein and none without a position", () => {
    expect(mapExtent(points)).toEqual({ x: 10, y: 10, width: 40, height: 20 });
    expect(mapExtent({ x: new Float32Array(), y: new Float32Array() })).toBeUndefined();
  });
});

describe("a group's part of the map", () => {
  const extent = mapExtent(points);

  it("stands around its proteins, with some of the map beside them", () => {
    const region = regionOfRows(points, [2, 3, 4, 5], extent);
    expect(region).toEqual({ x: 5, y: 9, width: 3, height: 3 });
  });

  it("does not stretch to one stray protein among many", () => {
    const x = Float32Array.from({ length: 21 }, (_, i) => (i === 20 ? 500 : i / 10));
    const y = Float32Array.from({ length: 21 }, (_, i) => i / 10);
    const region = regionOfRows({ x, y }, x.keys(), { x: 0, y: 0, width: 1, height: 1 });
    expect(region?.width).toBeLessThan(5);
  });

  it("is unknown for a group without a place", () => {
    expect(regionOfRows(points, [2], extent)).toBeUndefined();
  });
});
