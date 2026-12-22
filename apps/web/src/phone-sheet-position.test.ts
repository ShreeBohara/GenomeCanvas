import { describe, expect, it } from "vitest";
import {
  cycledPosition,
  nearestPosition,
  peekFor,
  sheetHeight,
  steppedPosition,
} from "./phone-sheet-position.js";

describe("sheetHeight", () => {
  it("rests at a peek, half the container and all but the command bar", () => {
    expect(sheetHeight("peek", 800)).toBe(80);
    expect(sheetHeight("half", 800)).toBe(400);
    expect(sheetHeight("full", 800)).toBe(728);
  });

  it("never makes the half taller than full or shorter than the peek in a small container", () => {
    expect(sheetHeight("half", 150)).toBe(80);
    expect(sheetHeight("full", 60)).toBe(60);
    expect(sheetHeight("half", 60)).toBe(60);
  });
});

describe("the peek", () => {
  it("gives a long name a second line on a tall phone only, and no more than that", () => {
    expect(peekFor(60, 812)).toBe(80);
    expect(peekFor(96, 812)).toBe(96);
    expect(peekFor(300, 812)).toBe(98);
    expect(peekFor(96, 640)).toBe(80);
    // With the bar, 351 by 44, and the one tool left beside it, 44 by 44.
    expect((98 * 375 + 351 * 44 + 44 * 44) / (375 * 812)).toBeLessThan(0.2);
  });

  it("is the height the sheet rests at", () => {
    expect(sheetHeight("peek", 812, 96)).toBe(96);
    expect(sheetHeight("half", 812, 96)).toBe(406);
  });
});

describe("nearestPosition", () => {
  it("snaps a released drag to the closest resting place", () => {
    expect(nearestPosition(120, 800)).toBe("peek");
    expect(nearestPosition(330, 800)).toBe("half");
    expect(nearestPosition(600, 800)).toBe("full");
  });
});

describe("steppedPosition and cycledPosition", () => {
  it("moves one place at a time and stops at the ends", () => {
    expect(steppedPosition("peek", 1)).toBe("half");
    expect(steppedPosition("full", 1)).toBe("full");
    expect(steppedPosition("peek", -1)).toBe("peek");
    expect(steppedPosition("full", -1)).toBe("half");
  });

  it("cycles a tapped handle up and back to the peek", () => {
    expect(cycledPosition("peek")).toBe("half");
    expect(cycledPosition("half")).toBe("full");
    expect(cycledPosition("full")).toBe("peek");
  });
});
