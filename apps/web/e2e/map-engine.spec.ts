// The map engine as a reader meets it: moves that animate and land exactly,
// the hand's gestures, the pointer, a lost GPU, the pixel ratio and rest.
import { readFileSync } from "node:fs";
import type * as Engine from "@genomecanvas/engine";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { cameraOf, mapState, openAtlas, settled, startedState } from "./helpers.js";
import type { MapState } from "./map-state.js";
import { cameraMoment, expectSteady, momentsDuring } from "./move-frames.js";
import { isPlacedRow, loneliestRow, readBuiltRelease } from "./release.js";

const release = readBuiltRelease();

function toScreen(state: MapState, wx: number, wy: number) {
  const [cx, cy, zoom] = state.camera;
  const [width, height] = state.viewport;
  return { x: (wx - cx) * zoom + width / 2, y: height / 2 - (wy - cy) * zoom };
}

function toWorld(state: MapState, sx: number, sy: number) {
  const [cx, cy, zoom] = state.camera;
  const [width, height] = state.viewport;
  return { x: cx + (sx - width / 2) / zoom, y: cy - (sy - height / 2) / zoom };
}

async function canvasBox(canvas: Locator) {
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("the map is not on screen");
  return box;
}

/** True where the map itself, not a label or a control over it, is at a page position. */
function mapIsAt(page: Page, x: number, y: number): Promise<boolean> {
  return page.evaluate(
    ([px, py]) => document.elementFromPoint(px as number, py as number)?.tagName === "CANVAS",
    [x, y],
  );
}

/** A place on the map with no protein within `clear` CSS pixels of it. */
async function emptyPlace(page: Page, canvas: Locator, state: MapState, clear: number) {
  const box = await canvasBox(canvas);
  const [width, height] = state.viewport;
  for (let gy = 0.2; gy < 0.85; gy += 0.05)
    for (let gx = 0.1; gx < 0.9; gx += 0.04) {
      const at = { x: Math.round(width * gx) + 0.5, y: Math.round(height * gy) + 0.25 };
      let crowded = false;
      for (let row = 0; row < release.rowCount && !crowded; row++) {
        if (!isPlacedRow(release, row)) continue;
        const p = toScreen(state, release.x[row] as number, release.y[row] as number);
        crowded = Math.hypot(p.x - at.x, p.y - at.y) < clear;
      }
      if (!crowded && (await mapIsAt(page, box.x + at.x, box.y + at.y))) return at;
    }
  throw new Error("no empty place on the map");
}

/** Pixels of two screenshots that differ, and the saturated pixels of the first. */
function comparePixels(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(
    async ([first, second]) => {
      const read = async (base64: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const surface = new OffscreenCanvas(image.width, image.height);
        const context = surface.getContext("2d");
        if (context === null) throw new Error("no 2d context");
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      };
      const [x, y] = [await read(first as string), await read(second as string)];
      let differing = 0;
      let saturated = 0;
      for (let i = 0; i < x.length; i += 4) {
        if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) differing++;
        const [r, g, bl] = [x[i] as number, x[i + 1] as number, x[i + 2] as number];
        if (Math.max(r, g, bl) - Math.min(r, g, bl) > 80) saturated++;
      }
      return { differing, saturated, same: x.length === y.length };
    },
    [a.toString("base64"), b.toString("base64")],
  );
}

/** Counts every animation frame the page asks for, from its first script on. */
async function countAnimationFrames(page: Page) {
  await page.addInitScript(() => {
    const counted = window as unknown as { animationFrames: number };
    counted.animationFrames = 0;
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      counted.animationFrames += 1;
      return request(callback);
    };
  });
}

async function workOver(page: Page, canvas: Locator, ms: number) {
  const frames = () =>
    page.evaluate(() => (window as unknown as { animationFrames: number }).animationFrames);
  const before = { state: await startedState(canvas), asked: await frames() };
  await page.waitForTimeout(ms);
  const after = { state: await startedState(canvas), asked: await frames() };
  return {
    drawn: after.state.counters.frames - before.state.counters.frames,
    ticks: after.state.counters.ticks - before.state.counters.ticks,
    hostCalls: after.state.counters.hostCalls - before.state.counters.hostCalls,
    animationFrames: after.asked - before.asked,
  };
}

const IDLE = { drawn: 0, ticks: 0, hostCalls: 0, animationFrames: 0 };

async function loseAndRestoreContext(canvas: Locator) {
  await canvas.evaluate((node) => {
    const gl = (node as HTMLCanvasElement).getContext("webgl2");
    const lose = gl?.getExtension("WEBGL_lose_context");
    if (!lose) throw new Error("no WEBGL_lose_context");
    (window as unknown as { restoreMap: () => void }).restoreMap = () => lose.restoreContext();
    lose.loseContext();
  });
  await expect.poll(async () => (await mapState(canvas))?.hasContext).toBe(false);
  await canvas.evaluate(() => (window as unknown as { restoreMap: () => void }).restoreMap());
  await expect.poll(async () => (await mapState(canvas))?.counters.restorations).toBe(1);
}

test.describe("programmatic moves", () => {
  const moves: [string, (page: Page) => Promise<void>][] = [
    ["the zoom-in button", (page) => page.getByRole("button", { name: "Zoom in" }).click()],
    ["the zoom-out button", (page) => page.getByRole("button", { name: "Zoom out" }).click()],
    ["the plus key", (page) => page.getByRole("application").press("+")],
    ["an arrow key", (page) => page.getByRole("application").press("ArrowLeft")],
  ];
  for (const [name, move] of moves)
    test(`${name} moves through the frames in between and lands exactly where a jump does`, async ({
      page,
    }) => {
      await page.clock.install();
      const canvas = await openAtlas(page);
      await expect(page.getByLabel("Find a protein")).toBeEnabled();
      const fitted = (await settled(canvas)).camera.join(",");
      const back = async () => {
        await page.getByRole("application").press("0");
        await expect.poll(async () => (await settled(canvas)).camera.join(",")).toBe(fitted);
      };

      await page.emulateMedia({ reducedMotion: "reduce" });
      const jumped = await momentsDuring(page, cameraMoment(canvas), () => move(page));
      // Where it was and where it went, and nothing in between.
      expect(jumped).toHaveLength(2);
      await back();

      await page.emulateMedia({ reducedMotion: "no-preference" });
      const animated = await momentsDuring(page, cameraMoment(canvas), () => move(page));
      expectSteady(animated);
      expect(animated.at(-1)).toEqual(jumped.at(-1));
    });

  test("showing every protein moves back through the frames in between to the very same view", async ({
    page,
  }) => {
    await page.clock.install();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const canvas = await openAtlas(page);
    await expect(page.getByLabel("Find a protein")).toBeEnabled();
    const fitted = (await settled(canvas)).camera;
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    expect((await settled(canvas)).camera).not.toEqual(fitted);
    const cameras = await momentsDuring(page, cameraMoment(canvas), () =>
      page.getByRole("button", { name: "Show every protein" }).click(),
    );
    expectSteady(cameras);
    expect(cameras.at(-1)).toEqual(fitted);
  });

  test("comparing shapes moves to the comparison through the frames in between, to the same view as a jump", async ({
    page,
  }) => {
    await page.clock.install();
    const compare = async (motion: "reduce" | "no-preference") => {
      await page.emulateMedia({ reducedMotion: motion });
      const canvas = await openAtlas(page, "/?focus=P04637");
      await expect(page.getByTestId("focus-pin")).toHaveText("TP53");
      await settled(canvas);
      return momentsDuring(page, cameraMoment(canvas), () =>
        page.getByRole("button", { name: "Compare shapes" }).click(),
      );
    };
    const jumped = await compare("reduce");
    expect(jumped).toHaveLength(2);
    const animated = await compare("no-preference");
    expectSteady(animated);
    // From the same focused view to the same comparison.
    expect(animated[0]).toEqual(jumped[0]);
    expect(animated.at(-1)).toEqual(jumped.at(-1));
  });
});

test.describe("the hand", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a double click zooms in twice as close about the place clicked", async ({ page }) => {
    await page.clock.install();
    const canvas = await openAtlas(page);
    await expect(page.getByLabel("Find a protein")).toBeEnabled();
    const before = await settled(canvas);
    const at = await emptyPlace(page, canvas, before, 24);
    const place = toWorld(before, at.x, at.y);
    const box = await canvasBox(canvas);
    expectSteady(
      await momentsDuring(page, cameraMoment(canvas), () =>
        page.mouse.dblclick(box.x + at.x, box.y + at.y),
      ),
    );
    const after = await settled(canvas);
    expect(after.camera[2]).toBe(before.camera[2] * 2);
    const still = toScreen(after, place.x, place.y);
    expect(still.x).toBeCloseTo(at.x, 6);
    expect(still.y).toBeCloseTo(at.y, 6);
    await expect(page).not.toHaveURL(/focus=/);
  });

  test("the wheel zooms about the pointer: in when turned away from the reader, out toward them", async ({
    page,
  }) => {
    const canvas = await openAtlas(page);
    const before = await settled(canvas);
    const box = await canvasBox(canvas);
    // Whole page pixels: a wheel event reports its position in whole pixels.
    const page0 = {
      x: Math.round(box.x + box.width * 0.35),
      y: Math.round(box.y + box.height * 0.6),
    };
    const at = { x: page0.x - box.x, y: page0.y - box.y };
    const place = toWorld(before, at.x, at.y);
    await page.mouse.move(page0.x, page0.y);
    await page.mouse.wheel(0, -240);
    await expect.poll(async () => (await cameraOf(canvas))[2]).toBeGreaterThan(before.camera[2]);
    const zoomed = await startedState(canvas);
    const still = toScreen(zoomed, place.x, place.y);
    expect(still.x).toBeCloseTo(at.x, 3);
    expect(still.y).toBeCloseTo(at.y, 3);
    await page.mouse.wheel(0, 480);
    await expect.poll(async () => (await cameraOf(canvas))[2]).toBeLessThan(zoomed.camera[2]);
  });

  test("the protein under the pointer is ringed, the cursor says so, and a click chooses that one", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const canvas = await openAtlas(page);
    await expect(page.getByLabel("Find a protein")).toBeEnabled();
    const surface = page.locator(".map-surface");
    const cursor = () => surface.evaluate((node) => getComputedStyle(node).cursor);
    const fitted = await settled(canvas);
    const box = await canvasBox(canvas);
    // The rows with the closest neighbours, where a neighbour was easiest to get by mistake.
    const crowded = Array.from({ length: release.rowCount }, (_, row) => row)
      .filter((row) => isPlacedRow(release, row))
      .map((row) => {
        const p = toScreen(fitted, release.x[row] as number, release.y[row] as number);
        let nearest = Number.POSITIVE_INFINITY;
        for (let other = 0; other < release.rowCount; other++) {
          if (other === row || !isPlacedRow(release, other)) continue;
          const q = toScreen(fitted, release.x[other] as number, release.y[other] as number);
          nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.y - q.y));
        }
        return { row, p, nearest };
      })
      .sort((a, b) => a.nearest - b.nearest || a.row - b.row);
    const empty = await emptyPlace(page, canvas, fitted, 24);
    await page.mouse.move(box.x + empty.x, box.y + empty.y);
    await expect.poll(async () => (await mapState(canvas))?.hovered).toBe(-1);
    expect(await cursor()).toBe("grab");

    let checked = 0;
    for (const { p } of crowded.slice(0, 16)) {
      const x = box.x + p.x + 0.4;
      const y = box.y + p.y - 0.3;
      if (!(await mapIsAt(page, x, y))) continue;
      const plain = await page.screenshot({
        clip: { x: x - 12, y: y - 12, width: 24, height: 24 },
      });
      await page.mouse.move(x, y);
      await expect.poll(async () => (await mapState(canvas))?.hovered).not.toBe(-1);
      const hovered = (await startedState(canvas)).hovered;
      expect(await cursor()).toBe("pointer");
      // The engine draws the ring: the place under the pointer looks different.
      const ringed = await page.screenshot({
        clip: { x: x - 12, y: y - 12, width: 24, height: 24 },
      });
      expect(ringed.equals(plain)).toBe(false);
      await page.mouse.down();
      await page.mouse.up();
      await expect(page).toHaveURL(
        new RegExp(`focus=${release.proteins[hovered]?.accession}(&|$)`),
      );
      await page.goBack();
      await expect(page).not.toHaveURL(/focus=/);
      await page.getByRole("application").press("0");
      await expect
        .poll(async () => (await settled(canvas)).camera.join(","))
        .toBe(fitted.camera.join(","));
      // Away from the map between dots, so the next one starts unhovered, and long
      // enough that the next click, on a dot close by, is not a double click.
      await page.mouse.move(box.x + empty.x, box.y + empty.y);
      await page.waitForTimeout(600);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(8);
  });
});

test("a click at the centre of a lone dot chooses that protein", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  const state = await settled(canvas);
  const row = loneliestRow(release);
  const box = await canvasBox(canvas);
  const p = toScreen(state, release.x[row] as number, release.y[row] as number);
  await page.mouse.click(box.x + p.x, box.y + p.y);
  await expect(page).toHaveURL(new RegExp(`focus=${release.proteins[row]?.accession}`));
});

test("draws the same proteins at the same places after the GPU is taken away and given back, without reloading", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  await page.evaluate(() => {
    (window as unknown as { sameDocument: boolean }).sameDocument = true;
  });
  // The pictures compare what the GPU draws. Region labels are page text over the
  // map: where a label's translucent background covers a dot, Chromium can round one
  // channel of that pixel differently once the context is new, though nothing moved.
  await page.addStyleTag({ content: ".group-label { visibility: hidden; }" });
  const before = await settled(canvas);
  const shotBefore = await canvas.screenshot();
  await loseAndRestoreContext(canvas);
  await expect
    .poll(async () => (await mapState(canvas))?.counters.frames)
    .toBeGreaterThan(before.counters.frames);
  const after = await settled(canvas);
  expect(after.camera).toEqual(before.camera);
  expect(after.counters.instances).toBe(release.placedCount);
  expect(after.hasContext).toBe(true);
  const pixels = await comparePixels(page, shotBefore, await canvas.screenshot());
  expect(pixels.same).toBe(true);
  // The map was drawn before, so equal pictures mean the same points in the same places.
  expect(pixels.saturated).toBeGreaterThan(release.placedCount * 10);
  expect(pixels.differing).toBe(0);
  expect(
    await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument),
  ).toBe(true);
});

test.describe("on a phone with three device pixels to the CSS pixel", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "no-preference",
  });

  test("draws two device pixels to the CSS pixel, not three", async ({ page }) => {
    const canvas = await openAtlas(page);
    const state = await startedState(canvas);
    const [width, height] = state.viewport;
    expect(await page.evaluate(() => window.devicePixelRatio)).toBe(3);
    expect(state.pixelRatio).toBe(2);
    expect(state.drawingBuffer).toEqual([Math.floor(width * 2), Math.floor(height * 2)]);
  });

  test("a tap that chooses a protein sends no click to what the choice moves under the finger", async ({
    page,
  }) => {
    const canvas = await openAtlas(page);
    await expect(page.getByLabel("Find a protein")).toBeEnabled();
    const state = await settled(canvas);
    const row = loneliestRow(release);
    const box = await canvasBox(canvas);
    const p = toScreen(state, release.x[row] as number, release.y[row] as number);
    await page.evaluate(() => {
      const page = window as unknown as { clicks: string[] };
      page.clicks = [];
      document.addEventListener(
        "click",
        (event) => page.clicks.push((event.target as Element).tagName),
        true,
      );
    });
    await page.touchscreen.tap(box.x + p.x, box.y + p.y);
    await expect(page).toHaveURL(new RegExp(`focus=${release.proteins[row]?.accession}`));
    // The reading sheet has opened by now; a click after the tap would have reached it.
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(
      [],
    );
  });

  test("a double tap zooms in twice as close about the place tapped", async ({ page }) => {
    await page.clock.install();
    const canvas = await openAtlas(page);
    await expect(page.getByLabel("Find a protein")).toBeEnabled();
    const before = await settled(canvas);
    const at = await emptyPlace(page, canvas, before, 40);
    const place = toWorld(before, at.x, at.y);
    const box = await canvasBox(canvas);
    expectSteady(
      await momentsDuring(page, cameraMoment(canvas), async () => {
        await page.touchscreen.tap(box.x + at.x, box.y + at.y);
        // The clock is stopped, so this is the whole gap between the taps: about a
        // person's, however long the computer takes to deliver them.
        await page.clock.runFor(100);
        await page.touchscreen.tap(box.x + at.x + 6, box.y + at.y - 4);
      }),
    );
    const after = await settled(canvas);
    expect(after.camera[2]).toBe(before.camera[2] * 2);
    const still = toScreen(after, place.x, place.y);
    expect(still.x).toBeCloseTo(at.x, 6);
    expect(still.y).toBeCloseTo(at.y, 6);
  });
});

test("an idle map does no work: after loading, after a move, after a resize, and after the GPU comes back", async ({
  page,
}) => {
  // Installed first, so that the count below wraps the clock's animation frames.
  await page.clock.install();
  await countAnimationFrames(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const canvas = await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  await settled(canvas);
  await page.waitForTimeout(500);
  expect(await workOver(page, canvas, 5_000)).toEqual(IDLE);

  expectSteady(
    await momentsDuring(page, cameraMoment(canvas), () =>
      page.getByRole("button", { name: "Zoom in" }).click(),
    ),
  );
  await settled(canvas);
  expect(await workOver(page, canvas, 5_000)).toEqual(IDLE);

  const wide = (await startedState(canvas)).viewport[0];
  await page.setViewportSize({ width: 900, height: 700 });
  await expect.poll(async () => (await startedState(canvas)).viewport[0]).not.toBe(wide);
  await settled(canvas);
  await page.waitForTimeout(500);
  expect(await workOver(page, canvas, 5_000)).toEqual(IDLE);

  await loseAndRestoreContext(canvas);
  await settled(canvas);
  await page.waitForTimeout(500);
  expect(await workOver(page, canvas, 5_000)).toEqual(IDLE);
});

// The engine itself, imported from the build into a page of the same origin:
// what the map screen will use for the legend's highlight and for regions.
const ENGINE = (() => {
  const client = new URL("../dist/client/", import.meta.url);
  const manifest = JSON.parse(
    readFileSync(new URL(".vite/manifest.json", client), "utf8"),
  ) as Record<string, { name?: string; file: string }>;
  const chunk = Object.values(manifest).find((entry) => entry.name === "engine");
  if (chunk === undefined) throw new Error("no engine chunk in the build");
  return `/${chunk.file}`;
})();

type EngineWindow = typeof window & {
  engine: typeof Engine;
  atlas: Engine.Atlas;
};

/** A blank page of the app's origin with the engine loaded and a 400 by 300 map on white. */
async function engineMap(page: Page, points: Engine.AtlasPoints) {
  await page.goto("/api/health");
  await page.evaluate(
    async ([url, { x, y, category }]) => {
      const chunk = (await import(url as string)) as Record<string, unknown>;
      // The chunk exports the engine's namespace under a minified name.
      const engine = [chunk, ...Object.values(chunk)].find(
        (value) => typeof (value as { createAtlas?: unknown })?.createAtlas === "function",
      ) as typeof Engine | undefined;
      if (engine === undefined) throw new Error("not the engine");
      document.body.replaceChildren();
      document.body.style.cssText = "margin:0;background:#ffffff";
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "position:fixed;left:0;top:0;width:400px;height:300px";
      document.body.append(canvas);
      const atlas = engine.createAtlas(canvas);
      atlas.setStyle({
        palette: ["#1b7a8c", "#c2410c", "#4d7c0f"],
        outline: "#ffffff",
        highlight: "#111111",
      });
      atlas.resize(400, 300, 1);
      atlas.setPoints({
        x: new Float32Array(x as number[]),
        y: new Float32Array(y as number[]),
        category: new Uint8Array(category as number[]),
      });
      Object.assign(window, { engine, atlas });
    },
    [ENGINE, { x: [...points.x], y: [...points.y], category: [...points.category] }] as const,
  );
  await page.waitForFunction(() => (window as EngineWindow).atlas.counters().frames > 0);
}

/** The colour drawn at a CSS pixel of the engine's map, read from the page. */
async function colourAt(page: Page, x: number, y: number) {
  const shot = await page.screenshot({
    clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 },
  });
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const surface = new OffscreenCanvas(1, 1);
    const context = surface.getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, shot.toString("base64"));
}

test.describe("the engine on its own", () => {
  // Three proteins of three roles, far apart, and one without a position.
  const three: Engine.AtlasPoints = {
    x: new Float32Array([-1, 0, 1, Number.NaN]),
    y: new Float32Array([0, 0, 0, Number.NaN]),
    category: new Uint8Array([0, 1, 2, 1]),
  };
  const white = [255, 255, 255];
  const palette = [
    [0x1b, 0x7a, 0x8c],
    [0xc2, 0x41, 0x0c],
    [0x4d, 0x7c, 0x0f],
  ];
  const faint = (rgb: number[]) => rgb.map((c) => c * 0.2 + 255 * 0.8);
  const near = (actual: number[], expected: number[], within = 6) =>
    actual.every((c, i) => Math.abs(c - (expected[i] as number)) <= within);

  async function centres(page: Page) {
    return page.evaluate(() =>
      [0, 1, 2].map(
        (row) => (window as EngineWindow).atlas.project(row) as { x: number; y: number },
      ),
    );
  }

  async function filterRoles(page: Page, filter: Engine.RoleFilter | null, reducedMotion = true) {
    await page.evaluate(
      ([f, reduced]) => {
        const { atlas } = window as EngineWindow;
        const drawn = atlas.counters().frames;
        atlas.setRoleFilter(f as Engine.RoleFilter | null, { reducedMotion: reduced as boolean });
        return drawn;
      },
      [filter, reducedMotion] as const,
    );
    await page.waitForFunction(() => !(window as EngineWindow).atlas.moving());
    // One more frame, so the screenshot shows the last strengths.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  }

  test("dims the proteins outside the chosen roles, or hides them, and a hidden one cannot be chosen", async ({
    page,
  }) => {
    await engineMap(page, three);
    const at = await centres(page);
    for (const [row, rgb] of palette.entries())
      expect(near(await colourAt(page, at[row]?.x ?? 0, at[row]?.y ?? 0), rgb)).toBe(true);

    await filterRoles(page, { roles: [0], others: "dim" });
    expect(near(await colourAt(page, at[0]?.x ?? 0, at[0]?.y ?? 0), palette[0] as number[])).toBe(
      true,
    );
    expect(
      near(await colourAt(page, at[1]?.x ?? 0, at[1]?.y ?? 0), faint(palette[1] as number[])),
    ).toBe(true);
    expect(
      near(await colourAt(page, at[2]?.x ?? 0, at[2]?.y ?? 0), faint(palette[2] as number[])),
    ).toBe(true);
    // A faint protein can still be chosen.
    expect(
      await page.evaluate(
        ([x, y]) => (window as EngineWindow).atlas.pick(x as number, y as number),
        [at[1]?.x, at[1]?.y],
      ),
    ).toBe(1);

    await filterRoles(page, { roles: [0], others: "hide" });
    expect(near(await colourAt(page, at[1]?.x ?? 0, at[1]?.y ?? 0), white)).toBe(true);
    expect(near(await colourAt(page, at[2]?.x ?? 0, at[2]?.y ?? 0), white)).toBe(true);
    expect(
      await page.evaluate(
        ([x, y]) => (window as EngineWindow).atlas.pick(x as number, y as number),
        [at[1]?.x, at[1]?.y],
      ),
    ).toBe(-1);
    expect(
      await page.evaluate(
        ([x, y]) => (window as EngineWindow).atlas.pick(x as number, y as number),
        [at[0]?.x, at[0]?.y],
      ),
    ).toBe(0);

    // A highlighted protein is drawn in full whatever its role.
    await page.evaluate(() => (window as EngineWindow).atlas.setHighlight(2));
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    expect(near(await colourAt(page, at[2]?.x ?? 0, at[2]?.y ?? 0), palette[2] as number[])).toBe(
      true,
    );
  });

  test("fades the roles in and out when motion is allowed, and ends exactly on the strengths asked for", async ({
    page,
  }) => {
    await page.clock.install();
    await engineMap(page, three);
    const fade = await momentsDuring(
      page,
      () =>
        page.evaluate(() => {
          const { atlas } = window as EngineWindow;
          return { values: [...atlas.roleStrengths().slice(0, 3)], moving: atlas.moving() };
        }),
      () =>
        page.evaluate(() =>
          (window as EngineWindow).atlas.setRoleFilter(
            { roles: [1], others: "hide" },
            { reducedMotion: false },
          ),
        ),
    );
    expectSteady(fade);
    expect(fade.at(-1)).toEqual([0, 1, 0]);
    const jumped = await page.evaluate(() => {
      const { atlas } = window as EngineWindow;
      atlas.setRoleFilter(null, { reducedMotion: true });
      return { moving: atlas.moving(), strengths: [...atlas.roleStrengths().slice(0, 3)] };
    });
    expect(jumped).toEqual({ moving: false, strengths: [1, 1, 1] });
  });

  test("refuses a role the map does not have", async ({ page }) => {
    await engineMap(page, three);
    const error = await page.evaluate(() => {
      try {
        (window as EngineWindow).atlas.setRoleFilter(
          { roles: [99], others: "dim" },
          { reducedMotion: true },
        );
        return "";
      } catch (e) {
        return String(e);
      }
    });
    expect(error).toMatch(/not a role/);
  });

  const grid = (() => {
    const x: number[] = [];
    const y: number[] = [];
    for (let i = -10; i <= 10; i++)
      for (let j = -10; j <= 10; j++) {
        x.push(i);
        y.push(j);
      }
    return { x: new Float32Array(x), y: new Float32Array(y), category: new Uint8Array(x.length) };
  })();

  const screens = [
    {
      name: "a laptop with a panel",
      size: [1440, 900, 1],
      insets: { left: 320, top: 0, right: 0, bottom: 0 },
    },
    {
      name: "a phone with a sheet",
      size: [375, 812, 3],
      insets: { left: 0, top: 0, right: 0, bottom: 260 },
    },
  ] as const;
  for (const screen of screens)
    test(`shows a whole region of the map, and reports what it shows, on ${screen.name}`, async ({
      page,
    }) => {
      await engineMap(page, grid);
      const result = await page.evaluate(
        ([[width, height, ratio], insets]) => {
          const { atlas } = window as EngineWindow;
          atlas.resize(width as number, height as number, ratio as number);
          atlas.setInsets(insets as Engine.Insets);
          const asked = { x: 2.5, y: -3, width: 6, height: 2 };
          atlas.showRegion(asked, { reducedMotion: true });
          const corners = [
            atlas.projectWorld(asked.x - asked.width / 2, asked.y - asked.height / 2),
            atlas.projectWorld(asked.x + asked.width / 2, asked.y + asked.height / 2),
          ];
          return { asked, shown: atlas.region(), corners, viewport: atlas.viewport() };
        },
        [screen.size, screen.insets] as const,
      );
      const { asked, shown, corners, viewport } = result;
      expect(shown.x).toBeCloseTo(asked.x, 9);
      expect(shown.y).toBeCloseTo(asked.y, 9);
      expect(shown.width).toBeGreaterThanOrEqual(asked.width - 1e-9);
      expect(shown.height).toBeGreaterThanOrEqual(asked.height - 1e-9);
      for (const corner of corners) {
        expect(corner.x).toBeGreaterThanOrEqual(screen.insets.left - 1e-6);
        expect(corner.x).toBeLessThanOrEqual(viewport.width - screen.insets.right + 1e-6);
        expect(corner.y).toBeGreaterThanOrEqual(screen.insets.top - 1e-6);
        expect(corner.y).toBeLessThanOrEqual(viewport.height - screen.insets.bottom + 1e-6);
      }
    });

  test("moves to a region through the frames in between and lands exactly where a jump does", async ({
    page,
  }) => {
    await page.clock.install();
    await engineMap(page, grid);
    const region = { x: -4, y: 6, width: 3, height: 3 };
    const animated = await momentsDuring(
      page,
      () =>
        page.evaluate(() => {
          const { atlas } = window as EngineWindow;
          const c = atlas.camera();
          return { values: [c.cx, c.cy, c.zoom], moving: atlas.moving() };
        }),
      () =>
        page.evaluate(
          (asked) =>
            (window as EngineWindow).atlas.showRegion(asked, {
              reducedMotion: false,
              durationMs: 1200,
            }),
          region,
        ),
    );
    // 1200 ms is 75 frames: a move that ignored how long it was asked to take would show
    // fewer, or more.
    expectSteady(animated, 70, 1200);
    const jumped = await page.evaluate((asked) => {
      const { atlas } = window as EngineWindow;
      atlas.fit();
      atlas.showRegion(asked, { reducedMotion: true });
      return { camera: atlas.camera(), moving: atlas.moving() };
    }, region);
    expect(jumped.moving).toBe(false);
    const { cx, cy, zoom } = jumped.camera;
    expect(animated.at(-1)).toEqual([cx, cy, zoom]);
  });

  test("refuses a region with no extent", async ({ page }) => {
    await engineMap(page, grid);
    const error = await page.evaluate(() => {
      try {
        (window as EngineWindow).atlas.showRegion(
          { x: 0, y: 0, width: 0, height: 1 },
          { reducedMotion: true },
        );
        return "";
      } catch (e) {
        return String(e);
      }
    });
    expect(error).toMatch(/not a region/);
  });
});
