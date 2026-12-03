import { expect, test } from "@playwright/test";
import { openAtlas } from "./helpers.js";
import { readBuiltRelease } from "./release.js";

const release = readBuiltRelease();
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
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await openAtlas(page, "/?focus=P04637");
  await expect(canvas).toHaveAttribute("data-shape-count", "0");
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect.poll(() => ranges.length).toBeGreaterThan(0);
  await expect(canvas).toHaveAttribute("data-point-count", String(release.placedCount));
  expect(await canvas.getAttribute("data-segments")).toBe("0");
  allow();
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-segments")))
    .toBeGreaterThanOrEqual(63);
  const counts = await canvas.evaluate((node) => (node as HTMLCanvasElement).dataset);
  const shapes = Number(counts.shapeCount),
    segments = Number(counts.segments),
    points = Number(counts.pointCount);
  expect(points + shapes).toBe(release.placedCount);
  expect(shapes).toBeLessThanOrEqual(128);
  expect(segments).toBeLessThanOrEqual(63 * shapes);
  expect(Number(counts.triangles)).toBe(2 * (points + segments));
  expect(Number(counts.instances)).toBe(points + segments);
  expect(Number(counts.drawCalls)).toBeLessThanOrEqual(2);
  expect(Number(counts.bufferBytes)).toBeLessThanOrEqual(
    9 * release.placedCount + 21 * 128 * 63 + 120,
  );
  expect(ranges.every((s) => /^bytes=\d+-\d+$/.test(s))).toBe(true);
  expect(requests.some((url) => url.includes("/backbones."))).toBe(false);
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
  await expect(canvas).toHaveAttribute("data-point-count", String(release.placedCount));
  await expect(canvas).toHaveAttribute("data-shape-count", "0");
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
  await expect(canvas).toHaveAttribute("data-shape-count", "0");
});

test("p53 can be picked on its outline beyond the dot's hit radius", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const canvas = await openAtlas(page, "/?focus=P04637");
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect(page.getByTestId("focus-pin")).toHaveAttribute("data-shape", "true");
  const row = release.proteins.findIndex((p) => p.accession === "P04637");
  const [cx = 0, cy = 0, z = 0] = ((await canvas.getAttribute("data-camera")) ?? "")
    .split(",")
    .map(Number);
  const box = await canvas.boundingBox();
  if (!box) throw Error("No map on screen");
  const x = box.x + box.width / 2 + ((release.x[row] as number) - cx) * z;
  const y = box.y + box.height / 2 - ((release.y[row] as number) - cy) * z;
  const label = page.getByTestId("protein-label");
  let found = false;
  for (let i = 0; i < 32 && !found; i++) {
    const angle = (i * Math.PI) / 16;
    await page.mouse.move(x + Math.cos(angle) * 33, y + Math.sin(angle) * 33);
    found = (await label.isVisible()) && ((await label.textContent()) ?? "").includes("TP53");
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
  const canvas = await openAtlas(page, "/?focus=P04637");
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await expect.poll(() => started).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Show every protein" }).click();
  unlock();
  await page.waitForLoadState("networkidle");
  await expect(canvas).toHaveAttribute("data-point-count", String(release.placedCount));
  await expect(canvas).toHaveAttribute("data-shape-count", "0");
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
  const before = await canvas.getAttribute("data-camera");
  await page.getByRole("application").press("ArrowRight");
  await expect.poll(() => canvas.getAttribute("data-camera")).not.toBe(before);
  await button.click();
  await expect(canvas).toHaveAttribute("data-camera", before ?? "");
  await expect(page.getByTestId("focus-pin")).toHaveText("TP53");
});
