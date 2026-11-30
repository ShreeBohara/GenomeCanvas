// Two stages: the map from the points alone, then the names. Failures in plain words.
import { expect, test } from "@playwright/test";
import { readBuiltRelease } from "./release.js";

const release = readBuiltRelease();
const files = release.manifest.files as Record<string, { path: string }>;

test("draws the map before the names arrive, and shows no name until they do", async ({ page }) => {
  let releaseNames: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    releaseNames = resolve;
  });
  await page.route(`**/${files.proteins?.path}`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveAttribute("data-instances", String(release.placedCount));
  // The map is up; nothing named yet, and the search waits.
  await expect(page.getByLabel("Find a protein")).toBeDisabled();
  await expect(page.getByTestId("group-label")).toHaveCount(0);
  const sample = release.proteins.slice(0, 20).flatMap((p) => [p.gene_symbol, p.name]);
  // textContent, not innerText: names hidden from sight must be absent too.
  const text = (await page.locator("main").textContent()) ?? "";
  for (const word of sample) if (word) expect(text).not.toContain(word);

  releaseNames();
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
});

test("keeps the map up when a later file does not arrive, says what is missing, and tries again", async ({
  page,
}) => {
  let fail = true;
  await page.route(`**/${files.groups?.path}`, async (route) => {
    if (fail) await route.abort("failed");
    else await route.continue();
  });
  await page.goto("/");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-instances",
    String(release.placedCount),
  );
  const notice = page.getByTestId("details-unavailable");
  await expect(notice).toContainText("did not arrive");
  await expect(notice).toContainText("The map itself is complete");
  fail = false;
  await notice.getByRole("button", { name: "Try again" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
});

test("refuses the whole release when a later file arrives damaged", async ({ page }) => {
  await page.route(`**/${files.unplaced?.path}`, async (route) => {
    const response = await route.fetch();
    const body = await response.body();
    body[body.length - 3] = (body[body.length - 3] ?? 0) ^ 1;
    await route.fulfill({ response, body });
  });
  await page.goto("/");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("The protein map could not be loaded");
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("says so in plain words when the points file arrives truncated", async ({ page }) => {
  await page.route(`**/${release.pointsPath}`, async (route) => {
    const response = await route.fetch();
    const body = await response.body();
    await route.fulfill({ response, body: body.subarray(0, Math.floor(body.length / 2)) });
  });
  await page.goto("/");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("The protein map could not be loaded");
  await expect(alert).toContainText("incomplete or damaged");
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("asks for the names, the groups and the unplaced list only after the map has painted", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  const timing = await page.evaluate(() => {
    const painted = performance.getEntriesByName("gc:map-painted")[0]?.startTime ?? Number.NaN;
    const starts = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .filter((r) => /\/(proteins|groups|unplaced)\.[0-9a-f]{16}\.json$/.test(r.name))
      .map((r) => r.startTime);
    return { painted, starts };
  });
  expect(timing.starts).toHaveLength(3);
  for (const start of timing.starts) expect(start).toBeGreaterThanOrEqual(timing.painted);
});

test("loads the names in a tab that is in the background when it opens", async ({ page }) => {
  // What a background tab is like: hidden, and no animation frame ever comes.
  await page.addInitScript(() => {
    Object.defineProperty(document, "visibilityState", { get: () => "hidden" });
    Object.defineProperty(document, "hidden", { get: () => true });
    window.requestAnimationFrame = () => 0;
  });
  await page.goto("/?focus=P04637");
  // Nothing was painted, and still the names arrived and the link's focus resolved.
  await expect(page.locator("canvas")).not.toHaveAttribute("data-instances", /\d/);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  await expect(page.getByTestId("focused").getByRole("heading")).toHaveText("TP53");
});
