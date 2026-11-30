import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CLASS_IDS,
  chroma,
  classesWithoutColour,
  classToken,
  closestPairs,
  NEUTRAL_CLASS_IDS,
  POINT_HIGHLIGHT_TOKEN,
  POINT_OUTLINE_TOKEN,
} from "./index.js";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const [light, dark] = css.split("@media (prefers-color-scheme: dark)") as [string, string];
const THEMES = [
  ["light", light],
  ["dark", dark],
] as const;

function hexOf(block: string, name: string): string | undefined {
  return new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i").exec(block)?.[1];
}

function paletteOf(block: string): Record<string, string> {
  return Object.fromEntries(CLASS_IDS.map((id) => [id, hexOf(block, classToken(id)) as string]));
}

// WCAG relative luminance and contrast, for the 3:1 that marks need against the page.
function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// The palette's floor: the closest two classes must stay at least this far
// apart in CIEDE2000 under normal vision and each simulated deficiency. About
// 10 is a difference seen at a glance between small marks; the chosen palette
// clears it in both themes (the closest pairs are printed in the 2E report).
const MIN_DISTANCE = 10;

describe("tokens.css", () => {
  it.each(THEMES)(
    "defines a colour for every class and the point styles, in the %s theme",
    (_, block) => {
      for (const name of [
        ...CLASS_IDS.map(classToken),
        POINT_OUTLINE_TOKEN,
        POINT_HIGHLIGHT_TOKEN,
      ]) {
        expect(hexOf(block, name), name).toMatch(/^#[0-9a-f]{6}$/i);
      }
    },
  );

  it.each(THEMES)("gives ten classes ten different colours in the %s theme", (_, block) => {
    expect(new Set(Object.values(paletteOf(block)).map((h) => h.toLowerCase())).size).toBe(10);
  });

  it.each(THEMES)(
    "keeps the closest two classes apart under every simulated colour vision, in the %s theme",
    (_, block) => {
      for (const pair of closestPairs(paletteOf(block))) {
        expect(pair.distance, `${pair.vision}: ${pair.a} and ${pair.b}`).toBeGreaterThanOrEqual(
          MIN_DISTANCE,
        );
      }
    },
  );

  it.each(THEMES)(
    "makes Other and Not classified grey and the rest colourful, in the %s theme",
    (_, block) => {
      const palette = paletteOf(block);
      for (const id of CLASS_IDS) {
        const c = chroma(palette[id] as string);
        if (NEUTRAL_CLASS_IDS.includes(id)) expect(c, id).toBeLessThan(6);
        else expect(c, id).toBeGreaterThan(25);
      }
    },
  );

  it.each(THEMES)("keeps body and muted text readable in the %s theme", (_, block) => {
    const surface = hexOf(block, "--gc-surface") as string;
    expect(contrast(hexOf(block, "--gc-text") as string, surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(hexOf(block, "--gc-text-muted") as string, surface)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it("outlines points with something that stands 3:1 off the light page", () => {
    expect(
      contrast(hexOf(light, POINT_OUTLINE_TOKEN) as string, hexOf(light, "--gc-bg") as string),
    ).toBeGreaterThanOrEqual(3);
  });

  it.each(THEMES)("keeps every %s class at 3:1 against the map and legend", (_, block) => {
    for (const token of ["--gc-bg", "--gc-surface"]) {
      const surface = hexOf(block, token) as string;
      for (const [id, hex] of Object.entries(paletteOf(block))) {
        expect(contrast(hex, surface), `${id} on ${token}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("classesWithoutColour", () => {
  it("names a class id the interface has no colour for", () => {
    expect(classesWithoutColour(["enzyme", "other"])).toEqual([]);
    expect(classesWithoutColour(["enzyme", "kinase"])).toEqual(["kinase"]);
  });
});
