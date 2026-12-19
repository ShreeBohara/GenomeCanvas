// How often a click on the centre of a dot selects that dot at whole-map zoom,
// through the real page with real input events. Run against a dev server
// serving the full edition, on this machine's GPU:
//
//   corepack pnpm dev:full                                         (another terminal)
//   corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source \
//     scripts/measure-picking.ts [url] [samples] [desktop|phone]
//
// Dots are sampled with a fixed seed. Each is classified first by whether its
// centre is visible: a dot drawn later, whose disc covers that centre, hides it,
// and a reader cannot aim at what is hidden. Each click is a real mouse click
// (desktop) or tap (phone) at the dot's projected centre; the protein the page
// then focuses is read from the address, and the whole map is restored before
// the next click.
import { pointRadius } from "@genomecanvas/engine";
import { chromium, type Page } from "@playwright/test";
import { readBuiltRelease } from "../e2e/release.js";

const base = process.argv[2] ?? "http://localhost:5173/";
const samples = Number(process.argv[3] ?? 200);
const device = process.argv[4] === "phone" ? "phone" : "desktop";

const release = readBuiltRelease("atlas-full");

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The camera as the page reports it: on demand if the page offers that, else from the canvas. */
async function cameraOf(page: Page): Promise<[number, number, number]> {
  return page.evaluate(() => {
    const canvas = document.querySelector(".map-drawing canvas") as
      | (HTMLCanvasElement & { mapState?: () => { camera: [number, number, number] } })
      | null;
    if (canvas === null) throw new Error("no map");
    if (typeof canvas.mapState === "function") return canvas.mapState().camera;
    return (canvas.dataset.camera ?? "").split(",").map(Number) as [number, number, number];
  });
}

const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const context = await browser.newContext(
    device === "phone"
      ? {
          viewport: { width: 375, height: 812 },
          deviceScaleFactor: 3,
          isMobile: true,
          hasTouch: true,
          reducedMotion: "reduce",
        }
      : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" },
  );
  const page = await context.newPage();
  await page.goto(base);
  const map = page.getByRole("application", { name: /^Map of [\d,]+ proteins/ });
  const canvas = map.locator("canvas");
  await canvas.waitFor();
  await page.waitForFunction(() => {
    const node = document.querySelector(".map-drawing canvas") as
      | (HTMLCanvasElement & { mapState?: () => { counters: { instances: number } } })
      | null;
    if (node === null) return false;
    if (typeof node.mapState === "function") return node.mapState().counters.instances > 0;
    return node.dataset.instances !== undefined;
  });
  await page.getByLabel("Find a protein").waitFor();
  await page.waitForTimeout(1000);
  const fitted = await cameraOf(page);
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("the map has no box");
  const [cx, cy, zoom] = fitted;

  // Instances are the placed rows in row order; a later instance is drawn over an earlier one.
  const placed: number[] = [];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (let row = 0; row < release.rowCount; row++) {
    const x = release.x[row] as number;
    const y = release.y[row] as number;
    if (Number.isNaN(x)) continue;
    placed.push(row);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const radius = pointRadius({ minX, minY, maxX, maxY }, placed.length, zoom);
  const screen = (row: number) => ({
    x: box.width / 2 + ((release.x[row] as number) - cx) * zoom,
    y: box.height / 2 - ((release.y[row] as number) - cy) * zoom,
  });
  // A grid of screen cells as wide as a disc finds every later disc over a centre.
  const cells = new Map<string, number[]>();
  placed.forEach((row, instance) => {
    const at = screen(row);
    const key = `${Math.floor(at.x / radius)},${Math.floor(at.y / radius)}`;
    const cell = cells.get(key);
    if (cell) cell.push(instance);
    else cells.set(key, [instance]);
  });
  const hidden = (instance: number): boolean => {
    const at = screen(placed[instance] as number);
    const col = Math.floor(at.x / radius),
      line = Math.floor(at.y / radius);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const other of cells.get(`${col + dx},${line + dy}`) ?? []) {
          if (other <= instance) continue;
          const o = screen(placed[other] as number);
          if (Math.hypot(o.x - at.x, o.y - at.y) < radius) return true;
        }
    return false;
  };

  const random = seeded(20261219);
  const results = {
    visible: { self: 0, neighbour: 0, none: 0 },
    hidden: { self: 0, neighbour: 0, none: 0 },
  };
  const neighbourDistances: number[] = [];
  let attempts = 0;
  let done = 0;
  // Two presses close in time and place are a double tap, which zooms instead
  // of choosing: each sample waits until the earlier one can no longer pair.
  let lastPress = 0;
  while (done < samples && attempts < samples * 20) {
    attempts++;
    const instance = Math.floor(random() * placed.length);
    const row = placed[instance] as number;
    const at = screen(row);
    const px = box.x + at.x;
    const py = box.y + at.y;
    // Only dots the reader can reach: inside the map and not under a control.
    const reachable = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x as number, y as number)?.tagName === "CANVAS",
      [px, py],
    );
    if (!reachable) continue;
    const kind = hidden(instance) ? "hidden" : "visible";
    const since = Date.now() - lastPress;
    if (since < 600) await page.waitForTimeout(600 - since);
    if (device === "phone") await page.touchscreen.tap(px, py);
    else await page.mouse.click(px, py);
    lastPress = Date.now();
    let focus: string | null = null;
    try {
      await page.waitForURL(/[?&]focus=/, { timeout: 1500 });
      focus = new URL(page.url()).searchParams.get("focus");
    } catch {
      focus = null;
    }
    const expected = release.proteins[row]?.accession;
    if (focus === null) results[kind].none++;
    else if (focus === expected) results[kind].self++;
    else {
      results[kind].neighbour++;
      const other = release.proteins.findIndex((p) => p.accession === focus);
      const o = screen(other);
      neighbourDistances.push(Math.hypot(o.x - at.x, o.y - at.y));
    }
    done++;
    if (focus !== null) {
      await page.goBack();
      await page.waitForURL((url) => !url.searchParams.has("focus"));
    }
    await map.press("0");
    const returned = page.waitForFunction(
      (expected) => {
        const node = document.querySelector(".map-drawing canvas") as
          | (HTMLCanvasElement & { mapState?: () => { camera: number[] } })
          | null;
        if (node === null) return false;
        const camera =
          typeof node.mapState === "function"
            ? node.mapState().camera.join(",")
            : (node.dataset.camera ?? "");
        return camera === expected;
      },
      fitted.join(","),
      { timeout: 10_000 },
    );
    await returned.catch(async () => {
      const now = await cameraOf(page);
      throw new Error(`the whole map came back at ${now.join(",")}, not ${fitted.join(",")}`);
    });
  }
  const share = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}%` : "n/a");
  const visibleTotal = results.visible.self + results.visible.neighbour + results.visible.none;
  const hiddenTotal = results.hidden.self + results.hidden.neighbour + results.hidden.none;
  console.log(
    JSON.stringify(
      {
        device,
        viewport: device === "phone" ? "375x812 at 3x, touch" : "1440x900 at 1x, mouse",
        camera: fitted,
        dotRadiusPx: radius,
        sampled: done,
        centreVisible: {
          ...results.visible,
          selectsThatDot: share(results.visible.self, visibleTotal),
        },
        centreHidden: {
          ...results.hidden,
          selectsThatDot: share(results.hidden.self, hiddenTotal),
        },
        neighbourDistancePx: neighbourDistances.sort((a, b) => a - b).map((d) => d.toFixed(2)),
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
