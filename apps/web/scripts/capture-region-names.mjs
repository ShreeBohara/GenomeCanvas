// Pictures of the map's group names, for the region-names step. Run against a
// local preview of the full edition. With a previous manifest's SHA-256 the same
// views are taken again with that edition served as the current one, so the
// earlier names can be compared at the same camera.
//
//   node scripts/capture-region-names.mjs <preview URL> <output folder> [previous sha256] [regions.json]
//
// regions.json, if given, is a list of {"name": string | null, "centre": [x, y]}
// in map coordinates: a candidate coarser level, drawn over the whole map.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [url, directory, previous, regionsFile] = process.argv.slice(2);
if (!url || !directory) throw new Error("Pass the local preview URL and an output folder.");
const base = new URL(url);
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
  throw new Error("Capture a local preview.");
await mkdir(directory, { recursive: true });
const regions = regionsFile ? JSON.parse(await readFile(regionsFile, "utf8")) : null;

// Headless Chromium on macOS needs these to draw the map with WebGL.
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});

const DEVICES = [
  ["desktop", 1440, 900],
  ["phone", 375, 812],
];

async function open(width, height, colorScheme, edition, path = "") {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    colorScheme,
    reducedMotion: "reduce",
  });
  if (edition) {
    const archived = await page.request.get(
      new URL(`release/atlas-full/manifest.${edition}.json`, base).href,
    );
    if (!archived.ok()) throw new Error(`No archived manifest ${edition}`);
    const body = await archived.body();
    await page.route("**/release/atlas-full/manifest.json", (route) =>
      route.fulfill({ contentType: "application/json", body }),
    );
  }
  await page.goto(new URL(path, base).href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => performance.getEntriesByName("gc:names-ready").length > 0,
    null,
    {
      timeout: 60_000,
    },
  );
  await page.locator('[data-testid="group-label"]:not([hidden])').first().waitFor();
  // Two frames, so the labels placed after the names arrived are on screen.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  return page;
}

async function shownNames(page) {
  return page
    .locator('[data-testid="group-label"]:not([hidden])')
    .evaluateAll((spans) => spans.map((s) => s.textContent));
}

// The candidate coarser level, drawn where the app would put a group's name.
async function drawRegions(page) {
  await page.evaluate((list) => {
    const canvas = document.querySelector(".map-drawing canvas");
    const layer = document.querySelector(".map-drawing [aria-hidden='true']");
    const [cx, cy, zoom] = canvas.dataset.camera.split(",").map(Number);
    const { width, height } = canvas.getBoundingClientRect();
    for (const span of layer.querySelectorAll("[data-testid='group-label']")) span.hidden = true;
    for (const region of list) {
      if (region.name === null) continue;
      const span = document.createElement("span");
      span.className = "group-label";
      span.textContent = region.name;
      span.style.fontWeight = "600";
      span.style.fontSize = "15px";
      const x = (region.centre[0] - cx) * zoom + width / 2;
      const y = height / 2 - (region.centre[1] - cy) * zoom;
      layer.append(span);
      const box = span.getBoundingClientRect();
      span.hidden = false;
      span.style.transform = `translate(${Math.round(x - box.width / 2)}px, ${Math.round(y - box.height / 2)}px)`;
    }
  }, regions);
}

const record = {};
try {
  for (const [device, width, height] of DEVICES) {
    for (const [when, edition] of [["after", null], ...(previous ? [["before", previous]] : [])]) {
      const page = await open(width, height, "light", edition);
      record[`map-${when}-${device}`] = await shownNames(page);
      await page.screenshot({ path: join(directory, `map-${when}-${device}.png`) });
      if (when === "after" && regions) {
        await drawRegions(page);
        await page.screenshot({ path: join(directory, `regions-candidate-${device}.png`) });
      }
      await page.close();
      const focused = await open(width, height, "light", edition, "?focus=P15172");
      record[`focus-${when}-${device}`] = await shownNames(focused);
      await focused.screenshot({ path: join(directory, `focus-${when}-${device}.png`) });
      await focused.close();
    }
    for (const colorScheme of ["light", "dark"]) {
      const page = await open(width, height, colorScheme, null, "?focus=P15172");
      const panel = page.getByTestId("focused");
      await panel.getByText("Its group's name", { exact: false }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(directory, `text-protein-${device}-${colorScheme}.png`) });
      await page.getByText(/^([\d,]+) protein groups$/).click();
      const table = page.getByTestId("groups").locator("table");
      await table.waitFor();
      await table.evaluate((el) => el.scrollIntoView({ block: "start" }));
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
        throw new Error(`Horizontal overflow at ${device}, ${colorScheme}`);
      await page.screenshot({ path: join(directory, `text-groups-${device}-${colorScheme}.png`) });
      // A row whose most significant annotations are passed over for its name.
      await table
        .locator("tbody tr", { hasText: "EGF-like domain" })
        .evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.screenshot({
        path: join(directory, `text-groups-passed-over-${device}-${colorScheme}.png`),
      });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
await writeFile(join(directory, "shown-names.json"), `${JSON.stringify(record, null, 1)}\n`);
