import { describe, expect, it } from "vitest";
import { inside, keyFits, MOST_COVERED, overlap, tallestPanel, wholeRows } from "./map-layout.js";

const bar = { width: 568, height: 44 };
const tools = { width: 44, height: 132 };

describe("the share of the window controls may cover", () => {
  it("opens the key on a desktop and closes it on a tablet", () => {
    const key = { width: 272, height: 500 };
    expect(keyFits({ width: 1440, height: 900 }, key, [bar, tools])).toBe(true);
    expect(keyFits({ width: 768, height: 1024 }, key, [bar, tools])).toBe(false);
  });

  it("holds a panel to what the other controls leave of the share", () => {
    const window = { width: 768, height: 1024 };
    const tallest = tallestPanel(window, 320, 900, [bar, tools]);
    const covered = 320 * tallest + 568 * 44 + 44 * 132;
    expect(covered).toBeLessThanOrEqual(MOST_COVERED * 768 * 1024);
    expect(covered).toBeGreaterThan(MOST_COVERED * 768 * 1024 - 320);
  });

  it("never makes a panel taller than its room, or less than nothing", () => {
    expect(tallestPanel({ width: 2560, height: 1440 }, 320, 700, [bar])).toBe(700);
    expect(tallestPanel({ width: 300, height: 500 }, 320, 700, [bar, bar])).toBe(0);
  });
});

describe("a phone held sideways", () => {
  it("gives a panel the room there is, where a fifth of the window would show one line", () => {
    const window = { width: 844, height: 390 };
    expect(tallestPanel(window, 304, 300, [bar, tools])).toBe(300);
    expect(tallestPanel({ ...window, height: 620 }, 304, 500, [bar, tools])).toBeLessThan(300);
  });
});

describe("a panel that scrolls", () => {
  const ends = [60, 180, 290, 334, 378, 422];
  it("ends with a whole row above what stays in sight", () => {
    expect(wholeRows(430, 60, ends)).toBe(334 + 60);
    expect(wholeRows(438, 60, ends)).toBe(378 + 60);
  });

  it("takes its room instead when whole rows would leave most of it empty", () => {
    expect(wholeRows(430, 60, [40])).toBe(430);
    expect(wholeRows(430, 0, [])).toBe(430);
  });
});

describe("boxes", () => {
  const box = { left: 10, top: 10, right: 20, bottom: 20 };
  it("knows a place inside one, and boxes that meet within a gap", () => {
    expect(inside([box], 15, 15)).toBe(true);
    expect(inside([box], 25, 15)).toBe(false);
    const beside = { left: 23, top: 10, right: 30, bottom: 20 };
    expect(overlap(box, beside)).toBe(false);
    expect(overlap(box, beside, 4)).toBe(true);
  });
});
