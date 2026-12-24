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
    const panels = [
      { left: 555, top: 0, right: 1000, bottom: 800 },
      { left: 480, top: 0, right: 1000, bottom: 360 },
      { left: 480, top: 420, right: 1000, bottom: 800 },
    ];
    const callouts = placeCallouts(centre, [at(1, 545, 390), at(2, 470, 380)], area, panels);
    expect(callouts.map((c) => c.key)).toEqual([2]);
  });

  it("keeps names and their lines off the chosen protein's own label", () => {
    // Where the label of UBAP2L stood over two of the names.
    const label = { left: 516, top: 388, right: 590, bottom: 412 };
    const callouts = placeCallouts(centre, crowd, area, [label]);
    expect(callouts.length).toBeGreaterThan(3);
    for (const { box, line } of callouts) {
      expect(overlap(box, label)).toBe(false);
      for (const [x, y] of line)
        expect(overlap({ left: x, right: x, top: y, bottom: y }, label)).toBe(false);
    }
  });

  it("on a phone, never covers a dot it names, nor draws a line that turns back", () => {
    const phone = { left: 8, top: 60, right: 367, bottom: 724 };
    const middle = { x: 187, y: 390 };
    // Dots near both edges, where the columns have nowhere to stand.
    const dots = [
      [20, 380],
      [30, 402],
      [340, 385],
      [352, 396],
      [350, 520],
      [190, 440],
      [120, 330],
    ].map(([x = 0, y = 0], i) => ({ key: i, x, y, width: 72 }));
    const callouts = placeCallouts(middle, dots, phone);
    expect(callouts.length).toBeGreaterThan(5);
    for (const { key, box, line, side } of callouts) {
      for (const { x, y } of [middle, ...dots])
        expect(overlap(box, { left: x - 5, right: x + 5, top: y - 5, bottom: y + 5 })).toBe(false);
      const [start, elbow] = line;
      const dot = dots[key];
      const outward = side === "left" ? -1 : 1;
      expect(((elbow?.[0] ?? 0) - (dot?.x ?? 0)) * outward).toBeGreaterThanOrEqual(0);
      expect(((start?.[0] ?? 0) - (elbow?.[0] ?? 0)) * outward).toBeGreaterThan(0);
      expect(box.left).toBeGreaterThanOrEqual(phone.left);
      expect(box.right).toBeLessThanOrEqual(phone.right);
    }
  });

  describe("where proteins are drawn as outlines", () => {
    const outlined = (key: number, x: number, y: number) => ({ ...at(key, x, y), outline: 34 });

    it("names them, near and far, off every outline, with lines that end around their own", () => {
      const shapes = [outlined(0, 590, 380), outlined(1, 400, 470), outlined(2, 900, 200)];
      const callouts = placeCallouts(centre, shapes, area);
      expect(callouts.map((c) => c.key).sort()).toEqual([0, 1, 2]);
      for (const { key, box, line } of callouts) {
        for (const { x, y } of shapes)
          expect(overlap(box, { left: x - 34, right: x + 34, top: y - 34, bottom: y + 34 })).toBe(
            false,
          );
        const [own, end] = [shapes[key], line.at(-1)];
        const away = Math.hypot((end?.[0] ?? 0) - (own?.x ?? 0), (end?.[1] ?? 0) - (own?.y ?? 0));
        expect(away).toBeCloseTo(34);
      }
    });

    it("takes a line across another outline only for a name that has no other way", () => {
      // Three on one another: whichever side it leaves by, the middle one's line meets a neighbour.
      const pile = [outlined(0, 680, 400), outlined(1, 700, 400), outlined(2, 720, 400)];
      const callouts = placeCallouts(centre, pile, area);
      expect(callouts.map((c) => c.key).sort()).toEqual([0, 1, 2]);
      expect(callouts.find((c) => c.key === 0)?.side).toBe("left");
      expect(callouts.find((c) => c.key === 2)?.side).toBe("right");
    });
  });
});
