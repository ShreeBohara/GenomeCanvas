// Times the atlas on this machine's GPU, against a running dev server:
//
//   corepack pnpm dev:full                             (in another terminal)
//   node scripts/measure.mjs [repeat] [frames] [url] [pixel ratio]
//
// It opens the page with the development-only ?measure switch, and ?repeat when
// a repeat count above 0 is given, in Chromium using the real GPU (Metal on
// macOS, through ANGLE), not the software renderer the end-to-end tests use,
// and prints what Atlas.measure reports. With `dev:full` and no repeat it times
// the whole proteome as it is: every placed protein, one instance each. The
// pixel ratio (default 2) is the device's; the drawing buffer the map actually
// allocates is printed beside it, with the load average, because other work on
// the machine changes the result.
import { loadavg } from "node:os";
import { chromium } from "@playwright/test";

const repeat = Number(process.argv[2] ?? 0);
const frames = Number(process.argv[3] ?? 600);
const base = process.argv[4] ?? "http://localhost:5173/";
const pixelRatio = Number(process.argv[5] ?? 2);

const browser = await chromium.launch({
  // GC_MEASURE_CHANNEL=chrome uses the installed Chrome, in a fresh profile, whose
  // headless frame pacing stays at the display's rate under load more often.
  channel: process.env.GC_MEASURE_CHANNEL ?? "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: pixelRatio,
  });
  const url = new URL(base);
  if (repeat > 0) url.searchParams.set("repeat", String(repeat));
  url.searchParams.set("measure", String(frames));
  const loadBefore = loadavg();
  await page.goto(url.href);
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  await page.waitForFunction(
    () => document.documentElement.dataset.measurement !== undefined,
    null,
    {
      timeout: 120_000,
    },
  );
  const measurement = JSON.parse(
    await page.evaluate(() => document.documentElement.dataset.measurement),
  );
  const drawingBuffer = await page.evaluate(() => {
    const canvas = document.querySelector(".map-drawing canvas");
    return canvas instanceof HTMLCanvasElement ? [canvas.width, canvas.height] : null;
  });
  const { frameIntervalsMs: _intervals, ...summary } = measurement;
  console.log(
    JSON.stringify(
      {
        renderer,
        viewport: `1440x900 CSS px at ${pixelRatio}x`,
        drawingBuffer,
        loadAverage: { before: loadBefore, after: loadavg() },
        ...summary,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
