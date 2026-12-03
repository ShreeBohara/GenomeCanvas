// Run against either version of the same release. The first panel after the
// identity is the comparison point even when the earlier build lacks annotations.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [url, directory] = process.argv.slice(2);
if (!url || !directory) throw new Error("Pass the local protein page URL and output directory.");
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw new Error("Capture a local atlas URL.");
await mkdir(directory, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [device, width, height] of [
    ["desktop", 1440, 900],
    ["phone", 375, 812],
  ]) {
    for (const colorScheme of ["light", "dark"]) {
      const page = await browser.newPage({
        viewport: { width, height },
        colorScheme,
        reducedMotion: "reduce",
      });
      await page.goto(url);
      await page.locator(".bb-plate canvas").waitFor();
      const panel = page.locator(".pr-identity + section");
      if (await panel.locator("#an-title").count()) await panel.locator(".an-function").waitFor();
      await panel.evaluate((el) => el.scrollIntoView({ block: "start" }));
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
        throw new Error(`Horizontal overflow at ${device}, ${colorScheme}`);
      await page.screenshot({ path: join(directory, `${device}-${colorScheme}.png`) });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
