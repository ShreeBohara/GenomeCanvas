import { describe, expect, it } from "vitest";
import { closestPairs, deltaE2000, perceivedLab } from "./colour-vision.js";

describe("deltaE2000", () => {
  // Test pairs from Sharma, Wu and Dalal (2005), table 1: pairs 1, 7, 13, 16, 17 and 25.
  it.each([
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  ] as const)("matches the published value for %j and %j", (a, b, expected) => {
    expect(deltaE2000(a, b)).toBeCloseTo(expected, 4);
    expect(deltaE2000(b, a)).toBeCloseTo(expected, 4);
  });
});

describe("simulated colour vision", () => {
  it("leaves greys grey under every deficiency", () => {
    for (const vision of ["protanopia", "deuteranopia", "tritanopia"] as const) {
      const [l, a, b] = perceivedLab("#808080", vision);
      expect(l).toBeCloseTo(perceivedLab("#808080", "normal")[0], 0);
      expect(Math.hypot(a, b)).toBeLessThan(2);
    }
  });

  it("makes red and green alike for protanopia and deuteranopia, and not for tritanopia", () => {
    const palette = { red: "#d62728", green: "#2ca02c" };
    const [normal, protan, deutan, tritan] = closestPairs(palette).map((p) => p.distance) as [
      number,
      number,
      number,
      number,
    ];
    expect(protan).toBeLessThan(normal / 2);
    expect(deutan).toBeLessThan(normal / 2);
    expect(tritan).toBeGreaterThan(protan * 2);
  });
});
