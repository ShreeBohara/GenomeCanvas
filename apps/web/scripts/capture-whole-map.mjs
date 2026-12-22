// Pictures of the whole map with the names that fit on it, at both sizes and in
// both themes, and where each name was drawn. Run against a local preview of the
// full edition, before and after a change to where names stand.
//
//   node scripts/capture-whole-map.mjs <preview URL> <output folder> <before|after>
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [url, directory, when] = process.argv.slice(2);
if (!url || !directory || !when) throw new Error("Pass the preview URL, a folder and a label.");
const base = new URL(url);
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
  throw new Error("Capture a local preview.");
await mkdir(directory, { recursive: true });

// Headless Chromium on macOS needs these to draw the map with WebGL.
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const drawn = {};
try {
  for (const [device, width, height] of [
    ["desktop", 1440, 900],
    ["phone", 375, 812],
  ]) {
    for (const colorScheme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: 1,
        colorScheme,
        reducedMotion: "reduce",
      });
      await page.goto(base.href, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        () => performance.getEntriesByName("gc:names-ready").length > 0,
        null,
        { timeout: 60_000 },
      );
      const names = page.locator('[data-testid="group-label"]:not([hidden])');
      await names.first().waitFor();
      // Two frames, so the labels placed after the names arrived are on screen.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      drawn[`${device}-${colorScheme}`] = await names.evaluateAll((spans) =>
        spans.map((span) => {
          const box = span.getBoundingClientRect();
          return [span.textContent, box.x + box.width / 2, box.y + box.height / 2];
        }),
      );
      await page.screenshot({ path: join(directory, `map-${when}-${device}-${colorScheme}.png`) });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
await writeFile(join(directory, `names-${when}.json`), `${JSON.stringify(drawn, null, 1)}\n`);
