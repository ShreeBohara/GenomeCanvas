// Run against the local Vite development app serving a full edition with map shapes.
import { chromium } from "@playwright/test";
const url = new URL(process.argv[2] ?? "http://localhost:5173/");
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw Error("Use a local edition");
url.searchParams.set("measure", String(Number(process.argv[3] ?? 180)));
url.searchParams.set("focus", "P04637");
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-gl=angle", "--use-angle=metal"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  let releaseTiles = () => {};
  const gate = new Promise((resolve) => {
    releaseTiles = resolve;
  });
  await page.route("**/shape-pack.*.bin", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto(url.href);
  await page.waitForFunction(() => !!document.documentElement.dataset.measurement);
  // The map's state, read when asked: the page writes nothing per frame.
  const mapState = () =>
    page.evaluate(() => document.querySelector(".map-drawing canvas").mapState());
  const camera = async () => (await mapState()).camera.join(",");
  async function run() {
    const startCamera = await camera();
    await page.evaluate(() => {
      delete document.documentElement.dataset.shapeMeasurement;
      window.dispatchEvent(new Event("gc:measure-path"));
    });
    await page.waitForFunction(() => !!document.documentElement.dataset.shapeMeasurement, null, {
      timeout: 120000,
    });
    return {
      startCamera,
      ...JSON.parse(await page.evaluate(() => document.documentElement.dataset.shapeMeasurement)),
    };
  }
  const points = await run();
  await page.getByRole("button", { name: "Compare shapes" }).click();
  await page.waitForFunction((previous) => {
    const state = document.querySelector(".map-drawing canvas")?.mapState?.();
    return state !== undefined && !state.moving && state.camera.join(",") !== previous;
  }, points.startCamera);
  const nearbyPoints = await run();
  if (nearbyPoints.maxSegments !== 0)
    throw Error("Shape data arrived before the points comparison");
  releaseTiles();
  await page.waitForFunction(
    () => (document.querySelector(".map-drawing canvas")?.mapState?.().counters.segments ?? 0) > 0,
  );
  await page.waitForLoadState("networkidle");
  const shapes = await run();
  if (shapes.startCamera !== nearbyPoints.startCamera) throw Error("The comparison camera moved");
  const backend = await page.evaluate(() => {
    const gl = document.querySelector(".map-drawing canvas").getContext("webgl2");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log(
    JSON.stringify(
      {
        browser: browser.version(),
        backend,
        viewport: [1440, 900],
        dpr: 1,
        points,
        nearbyPoints,
        shapes,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
