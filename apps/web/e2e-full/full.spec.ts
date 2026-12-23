// The whole proteome on this machine. Skipped when atlas-full has not been built.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  cameraOf,
  instancesDrawn,
  openAbout,
  openAtlas,
  settled,
  startedState,
} from "../e2e/helpers.js";
import { expectPhoneMapFit } from "../e2e/phone-map-fit.js";
import {
  type BuiltRelease,
  readBuiltFile,
  readBuiltRelease,
  readOtherNames,
  releaseFolder,
} from "../e2e/release.js";

const BUILT = existsSync(new URL("manifest.json", releaseFolder("atlas-full")));
test.skip(!BUILT, "atlas-full has not been built: corepack pnpm forge:full");
const release: BuiltRelease | null = BUILT ? readBuiltRelease("atlas-full") : null;
const full = () => release as BuiltRelease;

test("draws every placed protein of the proteome in at most two draw calls", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect.poll(() => instancesDrawn(canvas)).toBe(full().placedCount);
  expect(full().placedCount).toBe(20_324);
  expect((await startedState(canvas)).counters.drawCalls).toBeLessThanOrEqual(2);
});

test("the cold map draws within its release data budget", async ({ page }) => {
  await openAtlas(page);
  const transfers = await page.evaluate(() => {
    const painted = performance.getEntriesByName("gc:map-painted")[0]?.startTime;
    if (painted === undefined) throw Error("No map frame was recorded");
    return performance
      .getEntriesByType("resource")
      .filter((e): e is PerformanceResourceTiming => e instanceof PerformanceResourceTiming)
      .filter((e) => e.name.includes("/release/") && e.startTime < painted)
      .map((e) => ({ file: new URL(e.name).pathname.split("/").pop(), bytes: e.encodedBodySize }));
  });
  expect(transfers.map((e) => e.file)).toEqual(["manifest.json", full().pointsPath]);
  expect(transfers.every((e) => e.bytes > 0)).toBe(true);
  expect(transfers.reduce((sum, e) => sum + e.bytes, 0)).toBeLessThanOrEqual(200_000);
});

test("fits the full map on a phone when the titin step has no position", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const digest = createHash("sha256")
    .update(readBuiltFile("manifest.json", "atlas-full"))
    .digest("hex");
  const canvas = await openAtlas(page, `/?trail=p53-titin&step=titin&release=${digest}`);
  await expect(page.getByRole("heading", { name: "Why titin has no position" })).toBeVisible();
  await expectPhoneMapFit(page, canvas, full());
  await expect(page.getByTestId("focus-pin")).toBeHidden();
});

test("finds TP53 and focuses it through the address", async ({ page }) => {
  await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled({ timeout: 30_000 });
  await page.getByLabel("Find a protein").fill("TP53");
  await expect(page.getByRole("option").first()).toContainText("TP53");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/focus=P04637/);
  await expect(page.getByTestId("focused").getByRole("heading", { level: 2 })).toHaveText("TP53");
  await page.goBack();
  await expect(page.getByTestId("focused")).toHaveCount(0);
});

test("finds proteins by their everyday names", async ({ page }) => {
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled({ timeout: 30_000 });
  const first = page.getByRole("option").first();
  for (const [query, symbol, called] of [
    ["HER2", "ERBB2", "HER2"],
    ["pd-l1", "CD274", "PD-L1"],
    ["OCT4", "POU5F1", "OCT4"],
    ["TNF-α", "TNF", "TNF-alpha"],
    ["P-gp", "ABCB1", "P-gp"],
  ] as const) {
    await search.fill(query);
    await expect(first).toContainText(`also called ${called}`);
    await expect(first.locator(".search-identity")).toContainText(symbol);
  }
  // What a protein is cut into, before the receptors that are named after it.
  await search.fill("bradykinin");
  await expect(first).toContainText("contains Bradykinin");
  await expect(first.locator(".search-identity")).toContainText("KNG1");
  // Two words that the recorded name has apart: "GABA(A) receptor subunit …".
  await search.fill("GABA receptor");
  await expect(first).toContainText(/also called GABA\S* receptor/);
  // Every protein that carries a shared name, not the best known one alone.
  const carriers = readOtherNames(full()).filter(
    ({ name, of }) => of === "protein" && name.toLowerCase() === "psa",
  );
  expect(carriers.length).toBeGreaterThan(1);
  await search.fill("PSA");
  for (const { row } of carriers) {
    const accession = full().proteins[row]?.accession as string;
    await expect(page.getByRole("option").filter({ hasText: accession })).toBeVisible();
  }
});

test("opens p53 from the keyboard even when an inducible protein also matches", async ({
  page,
}) => {
  await openAtlas(page);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled({ timeout: 30_000 });

  await search.fill("p53");
  const results = page.getByRole("listbox", { name: "Search results" });
  await expect(results.getByRole("group", { name: "Proteins" }).getByRole("option")).toHaveCount(8);
  await search.press("Enter");
  await expect(page).toHaveURL(/[?&]focus=P04637/);
  await expect(page.getByTestId("focused").getByRole("heading", { level: 2 })).toHaveText("TP53");

  for (const [query, accession] of [
    ["TP53", "P04637"],
    // Not TP53I11, whose accession comes first.
    ["TP5", "P04637"],
    ["P04637", "P04637"],
    ["titin", "Q8WZ42"],
  ] as const) {
    await search.fill(query);
    await expect(results.getByRole("option", { selected: true })).toContainText(accession);
    await search.press("Enter");
    await expect(page).toHaveURL(new RegExp(`[?&]focus=${accession}`));
  }
});

test("says titin is not on the map, with the release's reason", async ({ page }) => {
  const canvas = await openAtlas(page, "/?focus=Q8WZ42");
  const reason = full().unplaced.find((u) => u.accession === "Q8WZ42")?.reason ?? "";
  await expect(page.getByTestId("not-on-map")).toContainText(reason, { timeout: 30_000 });
  await expect(page.getByTestId("focus-pin")).toBeHidden();
  // With no place to go to, the map keeps showing every protein that has one.
  const { region } = await settled(canvas);
  for (const [axis, middle, size] of [
    [full().x, region.x, region.width],
    [full().y, region.y, region.height],
  ] as const) {
    const placed = axis.filter((value) => Number.isFinite(value));
    expect(Math.min(...placed)).toBeGreaterThanOrEqual(middle - size / 2);
    expect(Math.max(...placed)).toBeLessThanOrEqual(middle + size / 2);
  }
});

test("offers the same gene's placed protein as a way to go to it", async ({ page }) => {
  const entry = full().unplaced.find((u) => u.same_gene_placed.length > 0);
  if (entry === undefined) throw new Error("no unplaced protein shares a gene with a placed one");
  const canvas = await openAtlas(page, `/?focus=${entry.accession}`);
  const other = entry.same_gene_placed[0] as string;
  const link = page.getByTestId("not-on-map").getByRole("button", { name: new RegExp(other) });
  await expect(link).toBeVisible({ timeout: 30_000 });
  const before = await cameraOf(canvas);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`focus=${other}`));
  await expect.poll(async () => (await cameraOf(canvas))[2]).toBeGreaterThan(before[2]);
});

test("shows a q-value stored as 0 as below 1e-300, never as 0", async ({ page }) => {
  expect(full().groups.some((g) => g.terms.some((t) => t.q_value === 0))).toBe(true);
  await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled({ timeout: 30_000 });
  await openAbout(page);
  await page.getByText(/^([\d,]+) protein groups$/).click();
  const table = page.getByTestId("groups");
  await expect(table).toContainText("q below 1e-300");
  await expect(table).not.toContainText(/q 0(\)|;|$)/);
});

test("measures the first paint of the map, the arrival of the names and the page's size", async ({
  page,
}) => {
  await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled({ timeout: 30_000 });
  const measured = await page.evaluate(() => {
    const mark = (name: string) => performance.getEntriesByName(name)[0]?.startTime ?? Number.NaN;
    return {
      mapPaintedMs: Math.round(mark("gc:map-painted")),
      namesReadyMs: Math.round(mark("gc:names-ready")),
      domNodes: document.getElementsByTagName("*").length,
    };
  });
  console.log(`atlas-full in this browser: ${JSON.stringify(measured)}`);
  expect(measured.mapPaintedMs).toBeLessThan(measured.namesReadyMs);
  expect(measured.domNodes).toBeLessThan(1_000);
});

// Lighthouse's mobile profile: 1.6 Mbit/s down, 750 kbit/s up, 150 ms round trip.
const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: 200_000,
  uploadThroughput: 93_750,
};

for (const [name, conditions] of [
  ["no throttling", null],
  ["slow 4G", SLOW_4G],
] as const) {
  test(`measures what the first paint downloads and how long it takes, ${name}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const session = await page.context().newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (conditions !== null) await session.send("Network.emulateNetworkConditions", conditions);
    await page.goto("/");
    await expect
      .poll(() => instancesDrawn(page.locator("canvas")), { timeout: 90_000 })
      .toBe(full().placedCount);
    await expect(page.getByLabel("Find a protein")).toBeEnabled({ timeout: 90_000 });
    const measured = await page.evaluate(() => {
      const mark = (n: string) => performance.getEntriesByName(n)[0]?.startTime ?? Number.NaN;
      const painted = mark("gc:map-painted");
      const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const before = resources.filter((r) => r.responseEnd <= painted);
      const sum = (list: PerformanceResourceTiming[], key: "transferSize" | "encodedBodySize") =>
        list.reduce((total, r) => total + r[key], 0);
      return {
        mapPaintedMs: Math.round(painted),
        namesReadyMs: Math.round(mark("gc:names-ready")),
        beforePaint: {
          files: before.map((r) => new URL(r.name).pathname.split("/").pop()),
          transferBytes: sum(before, "transferSize"),
          bodyBytes: sum(before, "encodedBodySize"),
        },
        allTransferBytes: sum(resources, "transferSize"),
      };
    });
    console.log(`atlas-full, ${name}: ${JSON.stringify(measured)}`);
    // The second stage waits for the paint, so the first paint downloads none of it.
    for (const stem of ["proteins.", "groups.", "unplaced."]) {
      expect(measured.beforePaint.files.some((f) => f?.startsWith(stem))).toBe(false);
    }
  });
}
