import { describe, expect, it } from "vitest";
import { placeLabels } from "./labels.js";

const VIEW = { left: 0, top: 0, right: 400, bottom: 300 };
const label = (key: number, x: number, y: number, width = 80) => ({ key, x, y, width, height: 16 });

describe("placeLabels", () => {
  it("places labels in the order given and leaves out one that would overlap", () => {
    const placed = placeLabels([label(0, 100, 100), label(1, 120, 104), label(2, 300, 200)], VIEW);
    expect(placed.map((p) => p.key)).toEqual([0, 2]);
    expect(placed[0]).toEqual({ key: 0, left: 60, top: 92 });
  });

  it("gives the place to the first candidate, so the caller's order decides", () => {
    const placed = placeLabels([label(1, 120, 104), label(0, 100, 100)], VIEW);
    expect(placed.map((p) => p.key)).toEqual([1]);
  });

  it("leaves out a label that would leave the view", () => {
    expect(placeLabels([label(0, 10, 100), label(1, 200, 299)], VIEW)).toEqual([]);
  });

  it("keeps labels out of the part a panel covers", () => {
    const area = { ...VIEW, left: 150 };
    expect(placeLabels([label(0, 100, 100), label(1, 250, 100)], area).map((p) => p.key)).toEqual([
      1,
    ]);
  });

  it("never covers a reserved spot, such as the focused protein", () => {
    const focused = { left: 95, top: 95, right: 105, bottom: 105 };
    expect(
      placeLabels([label(0, 100, 100), label(1, 300, 100)], VIEW, [focused]).map((p) => p.key),
    ).toEqual([1]);
  });

  it("re-evaluates as the view changes: zoomed in, both fit", () => {
    const close = placeLabels([label(0, 100, 100), label(1, 200, 100)], VIEW);
    expect(close.map((p) => p.key)).toEqual([0, 1]);
  });
});
