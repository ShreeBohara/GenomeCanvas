import { describe, expect, it } from "vitest";
import { type CalloutTarget, placeCallouts } from "./callouts.js";
import { overlap } from "./map-layout.js";

const area = { left: 0, top: 60, right: 1000, bottom: 800 };
const centre = { x: 500, y: 400 };
const at = (key: number, x: number, y: number): CalloutTarget => ({ key, x, y, width: 60 });

describe("placeCallouts", () => {
  // Six proteins on nearly the same spot, as NFATC1 to NFATC4 are beside p53.
  const crowd = [3, 1, 2, 0, 5, 4].map((i) => at(i, 510 + i, 398 + i));

  it("gives every name a line of its own, in the order of the dots", () => {
    const callouts = placeCallouts(centre, crowd, area);
    expect(callouts.map((c) => c.key)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const [i, a] of callouts.entries())
      for (const b of callouts.slice(i + 1)) expect(overlap(a.box, b.box)).toBe(false);
  });

  it("puts names on the side their dots are on, clear of the chosen protein", () => {
    const callouts = placeCallouts(centre, [at(1, 470, 380), at(2, 540, 380)], area);
    expect(callouts.map((c) => c.side)).toEqual(["left", "right"]);
    expect(callouts[0]?.box.right).toBeLessThan(centre.x - 40);
    expect(callouts[1]?.box.left).toBeGreaterThan(centre.x + 40);
  });

  it("keeps a column inside the area when its dots crowd an edge", () => {
    const low = [0, 1, 2, 3].map((i) => at(i, 980, 790 + i));
    const callouts = placeCallouts({ x: 960, y: 780 }, low, area);
    expect(callouts).toHaveLength(4);
    for (const { box } of callouts) {
      expect(box.bottom).toBeLessThanOrEqual(area.bottom);
      expect(box.right).toBeLessThanOrEqual(area.right);
    }
  });

  it("ends each leader at its own dot's ring", () => {
    for (const { key, line } of placeCallouts(centre, crowd, area)) {
      const dot = crowd.find((t) => t.key === key);
      const end = line.at(-1);
      expect(
        Math.hypot((end?.[0] ?? 0) - (dot?.x ?? 0), (end?.[1] ?? 0) - (dot?.y ?? 0)),
      ).toBeCloseTo(8);
    }
  });

  it("names far-off proteins beside their own dots, so no line crosses the map", () => {
    const far = [0, 1, 2].map((i) => at(i, 900 + i, 200 + 30 * i));
    const callouts = placeCallouts(centre, [...far, at(3, 520, 410)], area);
    expect(callouts.map((c) => c.key).sort()).toEqual([0, 1, 2, 3]);
    for (const { line } of callouts) {
      const [start, end] = [line[0], line.at(-1)];
      expect(Math.abs((start?.[0] ?? 0) - (end?.[0] ?? 0))).toBeLessThan(90);
    }
    // With no room on the right of the map's edge, they stand on the left of their dots.
    const edge = placeCallouts(centre, [at(1, 970, 200)], area);
    expect(edge[0]?.side).toBe("left");
  });

  it("leaves out a name that would stand on a panel", () => {
    const panel = { left: 560, top: 0, right: 1000, bottom: 800 };
    expect(placeCallouts(centre, [at(1, 540, 380), at(2, 470, 380)], area, [panel])).toHaveLength(
      1,
    );
  });
});
