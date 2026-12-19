// Pictures of the screens the interface steps compare, in the same states before
// and after a change: the map, the p53 page and the walkthrough's first step, at
// desktop and phone sizes in both themes. Pass --pieces instead for one picture
// of the whole development page of shared pieces, which shows both themes side
// by side and which only the development server serves.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const [base, directory] = args.filter((arg) => !arg.startsWith("--"));
if (!base || !directory) throw new Error("Pass the local app URL and an output directory.");
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname))
  throw new Error("Capture a local app.");

const sizes = [
  ["desktop", 1440, 900, 1],
  ["phone", 375, 812, 2],
];
const themes = ["light", "dark"];

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  // Labels and panels place themselves a frame or two after the data arrives.
  await page.waitForTimeout(800);
}

async function openMap(page) {
  await page.goto(new URL("/", base).href);
  // The first frame with points on it, as the map's engine reports it (src/map-state.ts).
  await page.waitForFunction(
    () => (document.querySelector(".map-drawing canvas")?.mapState?.().counters.instances ?? 0) > 0,
    null,
    { timeout: 60_000 },
  );
}

const views = {
  async map(page) {
    await openMap(page);
  },
  async "p53-page"(page) {
    await page.goto(new URL("/p/P04637", base).href);
    await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 60_000 });
    await page.waitForLoadState("networkidle");
  },
  async walkthrough(page) {
    await openMap(page);
    await page.getByRole("link", { name: "Follow p53 and titin" }).click();
    await page
      .getByRole("heading", { name: "Why p53 has a position" })
      .waitFor({ timeout: 60_000 });
  },
  async pieces(page) {
    await page.goto(new URL("/dev/pieces", base).href);
    await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 60_000 });
    // Show a tooltip in each theme: one by keyboard focus, one by pointer.
    const about = page.getByRole("button", { name: "About positions" });
    await about.last().focus();
    await about.first().hover();
    await page.waitForTimeout(500);
  },
};

const chosen = args.includes("--pieces") ? ["pieces"] : ["map", "p53-page", "walkthrough"];
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  for (const view of chosen) {
    for (const [device, width, height, deviceScaleFactor] of sizes) {
      for (const colorScheme of themes) {
        if (view === "pieces" && (device === "phone" || colorScheme === "dark")) continue;
        const page = await browser.newPage({
          // The pieces page is taller than a desktop window. A full-page picture
          // would resize the window and move the pointer off the open tooltip.
          viewport: { width, height: view === "pieces" ? 1060 : height },
          deviceScaleFactor,
          colorScheme,
          reducedMotion: "reduce",
        });
        await views[view](page);
        await settle(page);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) console.warn(`${view} ${device} ${colorScheme}: ${overflow} px overflow`);
        const name = view === "pieces" ? "pieces" : `${view}-${device}-${colorScheme}`;
        await page.screenshot({ path: join(directory, `${name}.png`) });
        console.log(`captured ${name}`);
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
