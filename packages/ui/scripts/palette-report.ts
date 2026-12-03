// Prints, for each theme, the closest two colour classes under normal vision
// and each simulated deficiency, and every class's CIELAB chroma:
//
//   corepack pnpm --filter @genomecanvas/web exec tsx ../../packages/ui/scripts/palette-report.ts
import { readFileSync } from "node:fs";
import { CLASS_IDS, chroma, classToken, closestPairs } from "../src/index.js";

const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
const [light, dark] = css.split("@media (prefers-color-scheme: dark)") as [string, string];
for (const [theme, block] of [
  ["light", light],
  ["dark", dark],
] as const) {
  const palette = Object.fromEntries(
    CLASS_IDS.map((id) => [
      id,
      new RegExp(`${classToken(id)}:\\s*(#[0-9a-f]{6})`, "i").exec(block)?.[1] as string,
    ]),
  );
  console.log(`${theme} theme`);
  for (const p of closestPairs(palette)) {
    console.log(
      `  ${p.vision.padEnd(13)} closest: ${p.a} ${palette[p.a]} and ${p.b} ${palette[p.b]}, CIEDE2000 ${p.distance.toFixed(1)}`,
    );
  }
  console.log(
    `  chroma: ${CLASS_IDS.map((id) => `${id} ${chroma(palette[id] as string).toFixed(1)}`).join(", ")}`,
  );
}
