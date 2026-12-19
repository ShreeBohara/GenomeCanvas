import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readTokenSheet } from "./token-sheet.js";

const css = readFileSync(new URL("./fonts.css", import.meta.url), "utf8");
const fontsDir = new URL("../fonts/", import.meta.url);
const sources = JSON.parse(readFileSync(new URL("sources.json", fontsDir), "utf8")) as {
  packages: { name: string; files: { name: string; sha256: string }[] }[];
};
const recorded = new Map(
  sources.packages.flatMap((source) => source.files.map((file) => [file.name, file.sha256])),
);

const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body = ""]) => {
  const field = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1]?.trim();
  return {
    family: field("font-family")?.replace(/"/g, ""),
    display: field("font-display"),
    src: field("src") ?? "",
  };
});

describe("fonts.css", () => {
  it("declares the faces it serves", () => {
    expect(faces.length).toBeGreaterThan(0);
  });

  it("shows fallback text at once and swaps when a face arrives", () => {
    for (const face of faces) expect(face.display, face.src).toBe("swap");
  });

  it("serves every face from this origin, never a local or remote copy", () => {
    for (const face of faces) {
      expect(face.src).toMatch(/^url\("\.\.\/fonts\/[\w-]+\.woff2"\) format\("woff2"\)$/);
    }
  });

  it("serves only files copied unchanged from the packages sources.json names", () => {
    for (const face of faces) {
      const name = /fonts\/([\w-]+\.woff2)/.exec(face.src)?.[1] ?? "";
      const bytes = readFileSync(new URL(name, fontsDir));
      expect(createHash("sha256").update(bytes).digest("hex"), name).toBe(recorded.get(name));
    }
  });

  it("uses every vendored font file", () => {
    const used = new Set(faces.map((face) => /fonts\/([\w-]+\.woff2)/.exec(face.src)?.[1]));
    for (const name of recorded.keys())
      if (name.endsWith(".woff2")) expect(used, name).toContain(name);
  });

  it("has a face for the first family of every font token", () => {
    const tokens = readTokenSheet(readFileSync(new URL("./tokens.css", import.meta.url), "utf8"));
    const families = new Set(faces.map((face) => face.family));
    const stacks = Object.entries(tokens.base).filter(([name]) => name.startsWith("--gc-font-"));
    expect(stacks.map(([name]) => name).sort()).toEqual([
      "--gc-font-condensed",
      "--gc-font-mono",
      "--gc-font-sans",
      "--gc-font-serif",
    ]);
    for (const [name, stack] of stacks) {
      const first = stack.split(",")[0]?.trim().replace(/"/g, "");
      expect(families, name).toContain(first);
    }
  });
});
