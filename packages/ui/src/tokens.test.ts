import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AA_MARK,
  AA_TEXT,
  CLASS_IDS,
  chroma,
  classesWithoutColour,
  classToken,
  closestPairs,
  contrast,
  MARK_TOKENS,
  NEUTRAL_CLASS_IDS,
  OTHER_TEXT_PAIRS,
  POINT_HIGHLIGHT_TOKEN,
  POINT_OUTLINE_TOKEN,
  readTokenSheet,
  SURFACE_TOKENS,
  TEXT_TOKENS,
} from "./index.js";

const sheet = readTokenSheet(readFileSync(new URL("./tokens.css", import.meta.url), "utf8"));
const light = { ...sheet.base, ...sheet.light };
const dark = { ...sheet.base, ...sheet.dark };
const THEMES = [
  ["light", light],
  ["dark", dark],
] as const;

function hexOf(theme: Readonly<Record<string, string>>, name: string): string {
  const value = theme[name];
  if (value === undefined || !/^#[0-9a-f]{6}$/.test(value))
    throw new Error(`${name} is not a lower-case #rrggbb colour: ${value}`);
  return value;
}

function paletteOf(theme: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(CLASS_IDS.map((id) => [id, hexOf(theme, classToken(id))]));
}

// The palette's floor: the closest two classes must stay at least this far
// apart in CIEDE2000 under normal vision and each simulated deficiency. About
// 10 is a difference seen at a glance between small marks; the chosen palette
// clears it in both themes (the closest pairs are printed in the 2E report).
const MIN_DISTANCE = 10;

describe("tokens.css", () => {
  it("holds the same dark values whether the system or the reader chose dark", () => {
    expect(sheet.darkPreferred).toEqual(sheet.dark);
  });

  it("gives the light and dark themes the same set of colours", () => {
    expect(Object.keys(sheet.dark).sort()).toEqual(Object.keys(sheet.light).sort());
  });

  it.each(THEMES)(
    "defines a colour for every class and the point styles, in the %s theme",
    (_, theme) => {
      for (const name of [
        ...CLASS_IDS.map(classToken),
        POINT_OUTLINE_TOKEN,
        POINT_HIGHLIGHT_TOKEN,
      ]) {
        expect(hexOf(theme, name), name).toMatch(/^#[0-9a-f]{6}$/);
      }
    },
  );

  it.each(THEMES)("gives ten classes ten different colours in the %s theme", (_, theme) => {
    expect(new Set(Object.values(paletteOf(theme))).size).toBe(10);
  });

  it.each(THEMES)(
    "keeps the closest two classes apart under every simulated colour vision, in the %s theme",
    (_, theme) => {
      for (const pair of closestPairs(paletteOf(theme))) {
        expect(pair.distance, `${pair.vision}: ${pair.a} and ${pair.b}`).toBeGreaterThanOrEqual(
          MIN_DISTANCE,
        );
      }
    },
  );

  it.each(THEMES)(
    "makes Other and Not classified grey and the rest colourful, in the %s theme",
    (_, theme) => {
      const palette = paletteOf(theme);
      for (const id of CLASS_IDS) {
        const c = chroma(palette[id] as string);
        if (NEUTRAL_CLASS_IDS.includes(id)) expect(c, id).toBeLessThan(6);
        else expect(c, id).toBeGreaterThan(25);
      }
    },
  );

  it.each(THEMES)("keeps body text well above AA in the %s theme", (_, theme) => {
    expect(
      contrast(hexOf(theme, "--gc-text"), hexOf(theme, "--gc-surface")),
    ).toBeGreaterThanOrEqual(7);
  });

  it.each(THEMES)("keeps every text colour at AA on every surface, in the %s theme", (_, theme) => {
    for (const text of TEXT_TOKENS) {
      for (const surface of SURFACE_TOKENS) {
        expect(
          contrast(hexOf(theme, text), hexOf(theme, surface)),
          `${text} on ${surface}`,
        ).toBeGreaterThanOrEqual(AA_TEXT);
      }
    }
    for (const [text, surface] of OTHER_TEXT_PAIRS) {
      expect(
        contrast(hexOf(theme, text), hexOf(theme, surface)),
        `${text} on ${surface}`,
      ).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(THEMES)(
    "keeps focus rings and control edges at 3:1 on every surface, in the %s theme",
    (_, theme) => {
      for (const mark of MARK_TOKENS) {
        for (const surface of SURFACE_TOKENS) {
          expect(
            contrast(hexOf(theme, mark), hexOf(theme, surface)),
            `${mark} on ${surface}`,
          ).toBeGreaterThanOrEqual(AA_MARK);
        }
      }
    },
  );

  it("outlines points with something that stands 3:1 off the light page", () => {
    expect(
      contrast(hexOf(light, POINT_OUTLINE_TOKEN), hexOf(light, "--gc-bg")),
    ).toBeGreaterThanOrEqual(3);
  });

  it.each(THEMES)("keeps every %s class at 3:1 against the map and legend", (_, theme) => {
    for (const token of ["--gc-bg", "--gc-surface"]) {
      const surface = hexOf(theme, token);
      for (const [id, hex] of Object.entries(paletteOf(theme))) {
        expect(contrast(hex, surface), `${id} on ${token}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("stops every duration when the system asks for reduced motion", () => {
    const durations = Object.keys(sheet.base).filter((name) => name.startsWith("--gc-duration-"));
    expect(durations.length).toBeGreaterThan(0);
    for (const name of durations) {
      expect(sheet.base[name], name).toMatch(/^[1-9]\d*ms$/);
      expect(sheet.reducedMotion[name], name).toBe("0ms");
    }
  });

  it("keeps every movement under 400 ms", () => {
    for (const [name, value] of Object.entries(sheet.base)) {
      if (name.startsWith("--gc-duration-"))
        expect(Number.parseInt(value, 10), name).toBeLessThan(400);
    }
  });
});

describe("classesWithoutColour", () => {
  it("names a class id the interface has no colour for", () => {
    expect(classesWithoutColour(["enzyme", "other"])).toEqual([]);
    expect(classesWithoutColour(["enzyme", "kinase"])).toEqual(["kinase"]);
  });
});
