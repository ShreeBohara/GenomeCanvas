import { describe, expect, it } from "vitest";
import { around, both, labelSpot } from "./label-spot.js";
import { overlap } from "./map-layout.js";

const screen = { width: 400, height: 300 };
const size = { width: 80, height: 20 };
const mark = around(200, 150, 16);

describe("labelSpot", () => {
  it("stands to the right, or to the side it is asked to prefer", () => {
    expect(labelSpot(mark, size, screen, []).box).toEqual({
      left: 216,
      top: 140,
      right: 296,
      bottom: 160,
    });
    expect(labelSpot(mark, size, screen, [], [], "left").side).toBe("left");
  });

  it("moves off a panel and off the edge of the screen", () => {
    const panel = { left: 250, top: 0, right: 400, bottom: 300 };
    expect(labelSpot(mark, size, screen, [panel]).side).toBe("left");
    expect(labelSpot(around(380, 150, 16), size, screen, []).side).toBe("left");
    expect(labelSpot(around(20, 150, 16), size, screen, [], [], "left").side).toBe("right");
  });

  it("covers names only when every other place would cover a panel", () => {
    const names = [around(260, 150, 20), around(140, 150, 20)];
    const spot = labelSpot(mark, size, screen, [], names);
    expect(names.some((name) => overlap(name, spot.box))).toBe(false);
    const panels = [
      { left: 0, top: 0, right: 400, bottom: 134 },
      { left: 0, top: 166, right: 400, bottom: 300 },
    ];
    expect(labelSpot(mark, size, screen, panels, names).side).toBe("right");
  });

  it("clears the keyboard's sight as well as the protein's dot", () => {
    const sight = around(214, 158, 15);
    const { box } = labelSpot(both(mark, sight), size, screen, []);
    expect(overlap(box, sight)).toBe(false);
  });
});
