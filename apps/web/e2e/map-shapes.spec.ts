import { expect, type Page, type Request, test } from "@playwright/test";
import { cameraOf, openAtlas, settled, startedState } from "./helpers.js";
import { readBuiltRelease } from "./release.js";

const release = readBuiltRelease();

/** Lets the page draw `frames` more frames, so that whatever has arrived is dealt with. */
const framesPass = (page: Page, frames: number) =>
  page.evaluate(
    (left) =>
      new Promise<void>((resolve) => {
        const next = () => (left-- > 0 ? requestAnimationFrame(next) : resolve());
        requestAnimationFrame(next);
      }),
    frames,
  );
test("only verified visible ranges replace dots and share a bounded geometry draw", async ({
  page,
}) => {
  let allow = () => {};
  const gate = new Promise<void>((resolve) => {
    allow = resolve;
  });
  const ranges: string[] = [];
  await page.route("**/shape-pack.*.bin", async (route) => {
    ranges.push(route.request().headers().range ?? "");
    await gate;
    await route.continue();
  });
  const whole: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/backbones.") && r.headers().range === undefined) whole.push(r.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await openAtlas(page, "/?focus=P04637");
  const counters = async () => (await startedState(canvas)).counters;
  expect((await counters()).shapes).toBe(0);
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect.poll(() => ranges.length).toBeGreaterThan(0);
  await expect.poll(async () => (await counters()).points).toBe(release.placedCount);
  expect((await counters()).segments).toBe(0);
  allow();
  await expect.poll(async () => (await counters()).segments).toBeGreaterThanOrEqual(63);
  const counts = await counters();
  const { shapes, segments, points } = counts;
  expect(points + shapes).toBe(release.placedCount);
  expect(shapes).toBeLessThanOrEqual(128);
  expect(segments).toBeLessThanOrEqual(63 * shapes);
  expect(counts.triangles).toBe(2 * (points + segments));
  expect(counts.instances).toBe(points + segments);
  expect(counts.drawCalls).toBeLessThanOrEqual(2);
  expect(counts.bufferBytes).toBeLessThanOrEqual(9 * release.placedCount + 21 * 128 * 63 + 120);
  expect(ranges.every((s) => /^bytes=\d+-\d+$/.test(s))).toBe(true);
  // The panel draws p53's own backbone from its range; the file itself is never fetched whole.
  expect(whole).toEqual([]);
});
test("a damaged tile leaves points available and explains the lost shapes", async ({ page }) => {
  await page.route("**/shape-pack.*.bin", (route) =>
    route.fulfill({ status: 206, body: Buffer.from([255]) }),
  );
  const canvas = await openAtlas(page, "/?focus=P04637");
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "could not be loaded or checked" }),
  ).toBeVisible();
  await expect
    .poll(async () => (await startedState(canvas)).counters.points)
    .toBe(release.placedCount);
  expect((await startedState(canvas)).counters.shapes).toBe(0);
});
test("an edition with no outline descriptors stays readable as points", async ({ page }) => {
  await page.route("**/manifest.json", async (route) => {
    const response = await route.fetch();
    const manifest = await response.json();
    delete manifest.files["shape-directory"];
    delete manifest.files["shape-pack"];
    await route.fulfill({ json: manifest });
  });
  const canvas = await openAtlas(page, "/?focus=P04637");
  await expect(page.getByTestId("focus-pin")).toHaveText("TP53");
  await expect(page.getByRole("button", { name: "Compare shapes" })).toHaveCount(0);
  expect((await startedState(canvas)).counters.shapes).toBe(0);
});

test("p53 can be picked on its outline beyond the dot's hit radius", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await openAtlas(page, "/?focus=P04637");
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect(page.getByTestId("focus-pin")).toHaveAttribute("data-shape", "true");
  const row = release.proteins.findIndex((p) => p.accession === "P04637");
  const [cx, cy, z] = await cameraOf(canvas);
  const box = await canvas.boundingBox();
  if (!box) throw Error("No map on screen");
  const x = box.x + box.width / 2 + ((release.x[row] as number) - cx) * z;
  const y = box.y + box.height / 2 - ((release.y[row] as number) - cy) * z;
  let found = false;
  for (let i = 0; i < 32 && !found; i++) {
    const angle = (i * Math.PI) / 16;
    await page.mouse.move(x + Math.cos(angle) * 33, y + Math.sin(angle) * 33);
    // The card stays away, because the chosen protein already has its name beside it.
    await expect(page.getByTestId("protein-label")).toBeHidden();
    found = (await startedState(canvas)).hovered === row;
  }
  expect(found).toBe(true);
});

test("a zoom out during a range request cannot restore stale outlines", async ({ page }) => {
  let unlock = () => {};
  const gate = new Promise<void>((resolve) => {
    unlock = resolve;
  });
  let started = 0;
  await page.route("**/shape-pack.*.bin", async (route) => {
    started++;
    await gate;
    await route.continue().catch(() => {});
  });
  // Every held request ends one way or the other: given up by the map, or answered.
  let ended = 0;
  const count = (request: Request) => {
    if (request.url().includes("/shape-pack.")) ended++;
  };
  page.on("requestfinished", count);
  page.on("requestfailed", count);
  const canvas = await openAtlas(page, "/?focus=P04637");
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect.poll(() => started).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Show every protein" }).click();
  // On its way out the map may still show the outlines it passes; at rest it shows none.
  await settled(canvas);
  await expect
    .poll(async () => (await startedState(canvas)).counters.points)
    .toBe(release.placedCount);
  // Answered only now, so that an outline drawn from a late answer would stay.
  unlock();
  await expect.poll(() => ended).toBeGreaterThanOrEqual(started);
  // An answer is checked and decoded before it could be drawn, so watch some frames go by.
  await framesPass(page, 60);
  expect((await startedState(canvas)).counters.shapes).toBe(0);
  await expect(page.getByText(/could not be loaded or checked/)).toHaveCount(0);
});

test("a repeated comparison restores the same neighbourhood for the selected protein", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await openAtlas(page, "/?focus=P04637");
  const button = page.getByRole("button", { name: "Compare shapes" });
  await button.click();
  await expect(page.getByTestId("focus-pin")).toHaveAttribute("data-shape-size", "64");
  const before = await cameraOf(canvas);
  await page.getByRole("application").press("ArrowRight");
  await expect.poll(() => cameraOf(canvas)).not.toEqual(before);
  await button.click();
  await expect.poll(() => cameraOf(canvas)).toEqual(before);
  await expect(page.getByTestId("focus-pin")).toHaveText("TP53");
});
