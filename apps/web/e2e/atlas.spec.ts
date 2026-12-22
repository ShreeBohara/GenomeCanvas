import { expect, test } from "@playwright/test";
import {
  axeViolations,
  cameraOf,
  instancesDrawn,
  openAbout,
  openAtlas,
  settled,
  startedState,
} from "./helpers.js";
import { isPlacedRow, loneliestRow, readBuiltRelease, rowOf } from "./release.js";

const release = readBuiltRelease();

test("draws one instance per placed protein, and none for the proteins without a position", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  expect(release.placedCount).toBeLessThan(release.rowCount);
  await expect.poll(() => instancesDrawn(canvas)).toBe(release.placedCount);
});

test("draws the whole atlas in at most two draw calls", async ({ page }) => {
  const canvas = await openAtlas(page);
  const { counters } = await startedState(canvas);
  expect(counters.drawCalls).toBeGreaterThanOrEqual(1);
  expect(counters.drawCalls).toBeLessThanOrEqual(2);
  // Two triangles per instanced point: the counter comes from the renderer, not the app.
  expect(counters.triangles).toBe(2 * release.placedCount);
});

test("puts coloured points on the canvas", async ({ page }) => {
  const canvas = await openAtlas(page);
  const png = await canvas.screenshot();
  const stats = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const surface = new OffscreenCanvas(image.width, image.height);
    const context = surface.getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    // The page's background, sampled at the bottom right corner, away from the panel.
    const at = data.length - 4 * Math.floor(image.width / 2);
    const background = [data[at], data[at + 1], data[at + 2]];
    let saturated = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] as number;
      const g = data[i + 1] as number;
      const b = data[i + 2] as number;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 80) saturated++;
    }
    return { background, saturated };
  }, png.toString("base64"));
  // Discs of radius 5 cover about 80 CSS pixels each; the classes with a hue
  // are coloured, not grey: the palette belongs to the data.
  expect(stats.saturated).toBeGreaterThan(release.placedCount * 10);
});

test("redraws the coloured map in the frame that resizes its bitmap", async ({ page }) => {
  const canvas = await openAtlas(page);
  await canvas.evaluate((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw new Error("expected the map canvas");
    const gl = node.getContext("webgl2");
    if (!gl) throw new Error("expected a WebGL map");
    const observer = new MutationObserver(() => {
      observer.disconnect();
      // Observe immediately after the bitmap changes, before another animation
      // frame can cover a blank canvas with a later, otherwise correct draw.
      const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      node.dataset.resizedWithPoints = String(pixels.some((value, i) => i % 4 === 3 && value > 0));
    });
    observer.observe(node, { attributes: true, attributeFilter: ["width", "height"] });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(canvas).toHaveAttribute("data-resized-with-points", "true");
});

test("moves the camera with an arrow key", async ({ page }) => {
  const canvas = await openAtlas(page);
  await page.getByRole("application").focus();
  const before = await cameraOf(canvas);
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await cameraOf(canvas))[0]).toBeGreaterThan(before[0]);
  const after = await cameraOf(canvas);
  expect(after[1]).toBe(before[1]);
  expect(after[2]).toBe(before[2]);
});

test("shows a protein's gene symbol and name when it is hovered", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  const row = loneliestRow(release);
  const protein = release.proteins[row];
  if (protein === undefined) throw new Error("no such row");
  const [cx, cy, zoom] = await cameraOf(canvas);
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("the canvas has no box");
  const sx = box.x + ((release.x[row] as number) - cx) * zoom + box.width / 2;
  const sy = box.y + box.height / 2 - ((release.y[row] as number) - cy) * zoom;

  const label = page.getByTestId("protein-label");
  await expect(label).toBeHidden();
  await page.mouse.move(sx + 1, sy + 1);
  await expect(label).toBeVisible();
  await expect(label).toContainText(protein.gene_symbol ?? protein.accession);
  if (protein.name !== null) await expect(label).toContainText(protein.name);
});

test("names labelled groups on the map and gives an unlabelled group nothing", async ({ page }) => {
  await openAtlas(page);
  const labelled = release.groups.filter((g) => g.label !== null).map((g) => g.label as string);
  const labels = page.getByTestId("group-label");
  await expect(labels.first()).toBeAttached();
  expect(await labels.count()).toBe(labelled.length);
  await expect.poll(async () => labels.filter({ visible: true }).count()).toBeGreaterThan(0);
  for (const text of await labels.filter({ visible: true }).allTextContents()) {
    expect(labelled).toContain(text);
  }
});

test("draws each group's name on the protein the release chose for it", async ({ page }) => {
  const canvas = await openAtlas(page);
  const labels = page.getByTestId("group-label");
  await expect.poll(async () => labels.filter({ visible: true }).count()).toBeGreaterThan(0);
  await settled(canvas);
  const [cx, cy, zoom] = await cameraOf(canvas);
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("the canvas has no box");
  const onScreen = (x: number, y: number) => ({
    x: box.x + (x - cx) * zoom + box.width / 2,
    y: box.y + box.height / 2 - (y - cy) * zoom,
  });
  const drawn = await labels.filter({ visible: true }).evaluateAll((spans) =>
    spans.map((span) => {
      const { left, right, top, bottom } = span.getBoundingClientRect();
      return { text: span.textContent, left, right, middle: (top + bottom) / 2 };
    }),
  );
  let awayFromTheMean = 0;
  const lifts: number[] = [];
  for (const label of drawn) {
    const group = release.groups.find((g) => g.label === label.text);
    if (group === undefined) throw new Error(`no group is called ${label.text}`);
    // Where the map draws that protein, not where the groups file says it is.
    const row = rowOf(release, group.place.accession);
    const at = onScreen(release.x[row] as number, release.y[row] as number);
    // Few proteins leave room to see the one under a name, so the name stands just above it.
    const lift = at.y - label.middle;
    expect(lift, `${label.text}, up and down`).toBeGreaterThanOrEqual(-1);
    expect(lift, `${label.text}, up and down`).toBeLessThanOrEqual(20);
    lifts.push(lift);
    expect(at.x, `${label.text}, left edge`).toBeGreaterThan(label.left);
    expect(at.x, `${label.text}, right edge`).toBeLessThan(label.right);

    const members = release.proteins.flatMap((p, i) => (p.group === group.group ? [i] : []));
    const mean = (of: Float32Array) =>
      members.reduce((sum, i) => sum + (of[i] as number), 0) / members.length;
    const middle = onScreen(mean(release.x), mean(release.y));
    if (Math.abs(label.middle + lift - middle.y) > 1) awayFromTheMean++;
  }
  // The same distance for every name: none is moved to make room for another.
  expect(Math.max(...lifts) - Math.min(...lifts)).toBeLessThanOrEqual(1.5);
  // Without this, a map that still used the members' mean could pass.
  expect(awayFromTheMean).toBeGreaterThan(0);
});

test("streams the three hello events in order", async ({ page }) => {
  await page.goto("/");
  const events = await page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const received: string[] = [];
        const source = new EventSource("/api/hello");
        source.addEventListener("hello", (event) => {
          received.push((event as MessageEvent<string>).data);
          if (received.length === 3) {
            source.close();
            resolve(received);
          }
        });
        source.onerror = () => {
          source.close();
          reject(new Error(`stream failed after ${received.length} events`));
        };
      }),
  );
  expect(events.map((e) => JSON.parse(e))).toEqual([
    { step: 1, of: 3, text: "Hello" },
    { step: 2, of: 3, text: "from the" },
    { step: 3, of: 3, text: "GenomeCanvas Worker" },
  ]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`passes an automated accessibility audit in the ${colorScheme} theme, with every note about the map open`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openAtlas(page);
    await openAbout(page);
    await page.getByRole("button", { name: /not on the map/ }).click();
    await page.getByText(/^([\d,]+) protein groups$/).click();
    await page.getByText("Method and limits", { exact: true }).click();
    await page.getByText("Sources and licences", { exact: true }).click();
    await page.getByLabel("Find a protein").fill("a");
    expect(await axeViolations(page)).toEqual([]);
  });
}

test("answers the health check", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("fits every placed protein within the map again after the window is resized", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  const before = await cameraOf(canvas);
  await page.setViewportSize({ width: 360, height: 740 });
  await expect.poll(async () => (await cameraOf(canvas))[2]).not.toBe(before[2]);
  const [cx, cy, zoom] = await cameraOf(canvas);
  const box = await canvas.boundingBox();
  const roles = await page.getByRole("region", { name: "Protein roles" }).boundingBox();
  const bar = await page.locator('[data-cover="bar"]').boundingBox();
  if (box === null || roles === null || bar === null) throw new Error("no box");
  // The map is the whole window; its proteins stand clear of what floats at its ends.
  expect([box.width, box.height]).toEqual([360, 740]);
  for (let i = 0; i < release.rowCount; i++) {
    if (!isPlacedRow(release, i)) continue;
    const sx = ((release.x[i] as number) - cx) * zoom + box.width / 2;
    const sy = box.height / 2 - ((release.y[i] as number) - cy) * zoom;
    expect(sx).toBeGreaterThan(0);
    expect(sx).toBeLessThan(box.width);
    expect(sy).toBeGreaterThan(bar.y + bar.height);
    expect(sy).toBeLessThan(roles.y);
  }
});
