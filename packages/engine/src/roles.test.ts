import { describe, expect, it } from "vitest";
import { blendStrengths, DIM_STRENGTH, roleStrengths } from "./roles.js";

describe("role strengths", () => {
  it("draws every role in full without a filter", () => {
    expect([...roleStrengths(null, 4)]).toEqual([1, 1, 1, 1]);
  });

  it("draws the other roles faintly, or not at all", () => {
    const dim = DIM_STRENGTH;
    expect([...roleStrengths({ roles: [1, 3], others: "dim" }, 4)]).toEqual([
      Math.fround(dim),
      1,
      Math.fround(dim),
      1,
    ]);
    expect([...roleStrengths({ roles: [2], others: "hide" }, 4)]).toEqual([0, 0, 1, 0]);
  });

  it("refuses a role the map does not have", () => {
    for (const role of [-1, 4, 1.5, Number.NaN])
      expect(() => roleStrengths({ roles: [role], others: "dim" }, 4)).toThrow(/not a role/);
  });

  it("blends toward the target and ends on it exactly", () => {
    const from = new Float32Array([1, 1, 0]);
    const to = new Float32Array([0, 0.2, 1]);
    const into = new Float32Array(3);
    expect([...blendStrengths(from, to, 0.5, into)]).toEqual([0.5, Math.fround(0.6), 0.5]);
    expect([...blendStrengths(from, to, 1, into)]).toEqual([...to]);
    expect([...blendStrengths(from, to, 7, into)]).toEqual([...to]);
  });
});
