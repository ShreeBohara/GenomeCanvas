import { describe, expect, it } from "vitest";
import {
  cycledPosition,
  nearestPosition,
  sheetHeight,
  steppedPosition,
} from "./phone-sheet-position.js";

describe("sheetHeight", () => {
  it("rests at a peek, half the container and all but the command bar", () => {
    expect(sheetHeight("peek", 800)).toBe(92);
    expect(sheetHeight("half", 800)).toBe(400);
    expect(sheetHeight("full", 800)).toBe(728);
  });

  it("never makes the half taller than full or shorter than the peek in a small container", () => {
    expect(sheetHeight("half", 150)).toBe(92);
    expect(sheetHeight("full", 60)).toBe(60);
    expect(sheetHeight("half", 60)).toBe(60);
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
