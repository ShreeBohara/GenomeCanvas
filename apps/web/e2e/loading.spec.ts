// Two stages: the map from the points alone, then the names. Failures in plain words.
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { instancesDrawn } from "./helpers.js";
import { readBuiltFile, readBuiltRelease } from "./release.js";

const release = readBuiltRelease();
const files = release.manifest.files as Record<string, { path: string }>;

function titinStepPath() {
  const releasePin = createHash("sha256").update(readBuiltFile("manifest.json")).digest("hex");
  return `/?trail=p53-titin&step=titin&release=${releasePin}`;
}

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
  await expect.poll(() => instancesDrawn(canvas)).toBe(release.placedCount);
  // The map is up; nothing named yet, and the search waits.
  await expect(page.getByLabel("Find a protein")).toBeDisabled();
  await expect(page.getByTestId("group-label")).toHaveCount(0);
  const sample = release.proteins.slice(0, 20).flatMap((p) => [p.gene_symbol, p.name]);
  // textContent, not innerText: names hidden from sight must be absent too. The
  // whole page, since the search sits in the frame's bar outside the main content.
  const text = (await page.locator("#root").textContent()) ?? "";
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
  await expect.poll(() => instancesDrawn(page.locator("canvas"))).toBe(release.placedCount);
  const notice = page.getByTestId("details-unavailable");
  await expect(notice).toContainText("did not arrive");
  await expect(notice).toContainText("The map data is available");
  fail = false;
  await notice.getByRole("button", { name: "Retry evidence" }).click();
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

test("reads a verified shared step before downloading the renderer", async ({ page }) => {
  let sendEngine = () => {};
  const held = new Promise<void>((resolve) => {
    sendEngine = resolve;
  });
  await page.route("**/assets/engine-*.js", async (route) => {
    await held;
    await route.continue();
  });
  const reason = release.unplaced.find((record) => record.accession === "Q8WZ42")?.reason;
  if (reason === undefined) throw new Error("The sample has no titin gap record");
  try {
    await page.goto(titinStepPath(), { waitUntil: "domcontentloaded" });
    const reading = page.getByRole("region", { name: "p53 and titin walkthrough" });
    await expect(reading.getByRole("heading", { name: "Why titin has no position" })).toBeVisible();
    await expect(reading).toContainText(reason);
    await reading.getByText("Evidence and sources", { exact: true }).click();
    await expect(reading.getByRole("link", { name: "Unplaced proteins" })).toBeVisible();
    expect(await instancesDrawn(page.locator("canvas"))).toBe(0);
  } finally {
    sendEngine();
  }
  await expect.poll(() => instancesDrawn(page.locator("canvas"))).toBe(release.placedCount);
  const timing = await page.evaluate(() => {
    const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    return {
      evidence: resources
        .filter((r) => /\/(proteins|groups|unplaced)\.[0-9a-f]{16}\.json$/.test(r.name))
        .map((r) => r.responseEnd),
      engine: resources.find((r) => /\/assets\/engine-/.test(r.name))?.startTime ?? Number.NaN,
    };
  });
  expect(timing.evidence).toHaveLength(3);
  expect(timing.engine).toBeGreaterThanOrEqual(Math.max(...timing.evidence));
});

test("refuses a shared step when the reason file has the right length and wrong bytes", async ({
  page,
}) => {
  await page.route(`**/${files.unplaced?.path}`, async (route) => {
    const response = await route.fetch();
    const body = await response.body();
    body[body.length - 3] = (body[body.length - 3] ?? 0) ^ 1;
    await route.fulfill({ response, body });
  });
  await page.goto(titinStepPath());
  await expect(
    page.getByRole("alert").filter({ hasText: /release evidence for this walkthrough/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why titin has no position" })).toHaveCount(0);
});

test("retries failed evidence without reloading a walkthrough whose graphics failed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let evidenceAvailable = false;
  let rendererAvailable = false;
  await page.route(`**/${files.unplaced?.path}`, async (route) => {
    if (evidenceAvailable) await route.continue();
    else await route.fulfill({ status: 503 });
  });
  await page.route("**/assets/engine-*.js", async (route) => {
    if (rendererAvailable) await route.continue();
    else await route.abort("failed");
  });

  await page.goto(titinStepPath(), { waitUntil: "domcontentloaded" });
  const graphics = page.getByRole("alert", { name: "The interactive protein map is unavailable" });
  const explanation = page.getByRole("heading", { name: "Why titin has no position" });
  const evidence = page.getByRole("complementary", { name: "Protein walkthrough" });
  const retry = evidence.getByRole("button", { name: "Retry evidence" });
  const reload = graphics.getByRole("button", { name: "Reload page" });
  await expect(graphics).toContainText("The graphics needed to draw the map did not load.");
  await expect(evidence.getByRole("alert")).toContainText(
    "The release evidence for this walkthrough could not be loaded.",
  );
  await expect(explanation).toHaveCount(0);
  await expect(retry).toBeVisible();
  await expect(reload).toBeVisible();
  // Nothing is drawn, so nothing is in view: no count and no filter claims otherwise.
  await expect(page.getByTestId("legend")).toHaveCount(0);
  await expect(page.getByTestId("scale-cue")).toHaveCount(0);
  const url = page.url();
  const navigationStart = await page.evaluate(() => performance.timeOrigin);

  evidenceAvailable = true;
  await retry.click();
  await expect(explanation).toBeVisible();
  await expect(evidence).toContainText("Longer than 12,000 residues.");
  await expect(page.getByRole("combobox", { name: "Find a protein" })).toBeEnabled();
  await expect(graphics).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page).toHaveURL(url);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(navigationStart);

  rendererAvailable = true;
  await Promise.all([page.waitForEvent("framenavigated"), reload.click()]);
  await expect(explanation).toBeVisible();
  await expect.poll(() => instancesDrawn(page.locator("canvas"))).toBe(release.placedCount);
  await expect(graphics).toHaveCount(0);
  await expect(page).toHaveURL(url);
  expect(await page.evaluate(() => performance.timeOrigin)).toBeGreaterThan(navigationStart);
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
  expect(await instancesDrawn(page.locator("canvas"))).toBe(0);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  await expect(page.getByTestId("focused").getByRole("heading", { level: 2 })).toHaveText("TP53");
});
