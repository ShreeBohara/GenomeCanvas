// What drawing the map at 1, 2 or 3 device pixels per CSS pixel costs and
// shows on a phone whose screen has 3: the time to draw a frame, and how sharp
// the result looks once the browser has scaled it to the screen.
//
//   corepack pnpm --filter @genomecanvas/web run build
//   (serve apps/web/dist/client on a local port, for example vite preview)
//   corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source \
//     scripts/measure-pixel-ratio.ts http://localhost:4182/ [frames]
//
// It needs the full edition on disk (corepack pnpm forge:full). In a page of the
// app's origin that loads nothing else, it imports the engine chunk and draws
// the edition's placed proteins on a 375 × 560 canvas, the map's share of a
// phone screen, with the drawing buffer's ratio capped at 1, 2 and 3. For each
// cap it times `frames` frames of the whole map, waiting for the GPU, and takes
// screenshots at the screen's own resolution at three zooms. Sharpness is the
// mean difference between neighbouring screen pixels, as a share of what the
// uncapped drawing shows; difference is the mean absolute difference from it,
// in 8-bit levels.
import { readFileSync } from "node:fs";
import { loadavg } from "node:os";
import { chromium } from "@playwright/test";
import { readBuiltRelease } from "../e2e/release.js";

const base = process.argv[2] ?? "http://localhost:4173/";
const frames = Number(process.argv[3] ?? 240);
const CLIENT = new URL("../dist/client/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL(".vite/manifest.json", CLIENT), "utf8")) as Record<
  string,
  { name?: string; file: string }
>;
const chunk = Object.values(manifest).find((entry) => entry.name === "engine");
if (chunk === undefined) throw new Error("no engine chunk in the build manifest");
const release = readBuiltRelease("atlas-full");

const SIZE = { width: 375, height: 560 };
const RATIOS = [1, 2, 3] as const;
const ZOOMS = [1, 6, 24] as const;

const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: true,
  });
  // tsx keeps the names of functions declared inside the code sent to the page
  // with a helper of its own, which the page does not have.
  await context.addInitScript({ content: "globalThis.__name = (target) => target;" });
  const page = await context.newPage();
  await page.goto(new URL("api/health", base).href);
  await page.evaluate(
    async ([url, x, y, category]) => {
      const loaded = (await import(url as string)) as Record<string, unknown>;
      // The chunk exports the engine's namespace under a minified name.
      const engine = [loaded, ...Object.values(loaded)].find(
        (value) => typeof (value as { createAtlas?: unknown })?.createAtlas === "function",
      );
      if (engine === undefined) throw new Error("not the engine");
      document.body.replaceChildren();
      document.body.style.cssText = "margin:0;background:#ffffff";
      Object.assign(window, {
        engine,
        points: {
          x: new Float32Array(x as number[]),
          y: new Float32Array(y as number[]),
          category: new Uint8Array(category as number[]),
        },
      });
    },
    [`/${chunk.file}`, [...release.x], [...release.y], [...release.category]] as const,
  );

  const timings: Record<number, unknown> = {};
  const shots: Record<string, string> = {};
  for (const ratio of RATIOS) {
    const drawn = await page.evaluate(
      async ([cap, size, count]) => {
        type Engine = typeof import("@genomecanvas/engine");
        const { engine, points } = window as unknown as {
          engine: Engine;
          points: import("@genomecanvas/engine").AtlasPoints;
        };
        const { width, height } = size as { width: number; height: number };
        const canvas = document.createElement("canvas");
        canvas.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px`;
        document.body.replaceChildren(canvas);
        const atlas = engine.createAtlas(canvas, { maxPixelRatio: cap as number });
        atlas.setStyle({
          palette: ["#1b7a8c", "#c2410c", "#4d7c0f", "#7c3aed", "#b91c1c", "#0f766e", "#a16207"],
          outline: "#ffffff",
          highlight: "#111111",
        });
        atlas.resize(width, height, window.devicePixelRatio);
        atlas.setPoints(points);
        const measured = await atlas.measure(count as number);
        Object.assign(window, { atlas });
        return {
          drawingBuffer: [canvas.width, canvas.height],
          medianRenderMs: measured.medianRenderMs,
          p99RenderMs: measured.p99RenderMs,
          maxRenderMs: measured.maxRenderMs,
        };
      },
      [ratio, SIZE, frames] as const,
    );
    timings[ratio] = drawn;
    for (const zoom of ZOOMS) {
      await page.evaluate(async (factor) => {
        const { atlas } = window as unknown as { atlas: import("@genomecanvas/engine").Atlas };
        atlas.fit();
        atlas.zoomBy(factor);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, zoom);
      const shot = await page.screenshot({ clip: { x: 0, y: 0, ...SIZE } });
      shots[`${ratio}@${zoom}`] = shot.toString("base64");
    }
    await page.evaluate(() =>
      (window as unknown as { atlas: import("@genomecanvas/engine").Atlas }).atlas.dispose(),
    );
  }

  const sharpness = await page.evaluate(
    async ([images, ratios, zooms]) => {
      const read = async (base64: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const surface = new OffscreenCanvas(image.width, image.height);
        const context = surface.getContext("2d");
        if (context === null) throw new Error("no 2d context");
        context.drawImage(image, 0, 0);
        return { data: context.getImageData(0, 0, image.width, image.height).data, w: image.width };
      };
      const luma = (d: Uint8ClampedArray, i: number) =>
        0.2126 * (d[i] as number) + 0.7152 * (d[i + 1] as number) + 0.0722 * (d[i + 2] as number);
      const edges = ({ data, w }: { data: Uint8ClampedArray; w: number }) => {
        const h = data.length / 4 / w;
        let sum = 0;
        for (let y = 0; y < h - 1; y++)
          for (let x = 0; x < w - 1; x++) {
            const i = 4 * (y * w + x);
            const here = luma(data, i);
            sum += Math.abs(luma(data, i + 4) - here) + Math.abs(luma(data, i + 4 * w) - here);
          }
        return sum / ((w - 1) * (h - 1));
      };
      const shots = images as Record<string, string>;
      const result: Record<string, Record<string, { sharpness: number; difference: number }>> = {};
      for (const zoom of zooms as readonly number[]) {
        const reference = await read(shots[`3@${zoom}`] as string);
        const referenceEdges = edges(reference);
        for (const ratio of ratios as readonly number[]) {
          const image = await read(shots[`${ratio}@${zoom}`] as string);
          let difference = 0;
          for (let i = 0; i < image.data.length; i += 4)
            for (let c = 0; c < 3; c++)
              difference += Math.abs(
                (image.data[i + c] as number) - (reference.data[i + c] as number),
              );
          result[`zoom ${zoom}`] ??= {};
          (result[`zoom ${zoom}`] as Record<string, { sharpness: number; difference: number }>)[
            `ratio ${ratio}`
          ] = {
            sharpness: Number((edges(image) / referenceEdges).toFixed(3)),
            difference: Number((difference / ((image.data.length / 4) * 3)).toFixed(2)),
          };
        }
      }
      return result;
    },
    [shots, RATIOS, ZOOMS] as const,
  );

  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info ? gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log(
    JSON.stringify(
      {
        browser: browser.version(),
        renderer,
        loadAverage: loadavg().map((n) => Number(n.toFixed(2))),
        canvas: SIZE,
        deviceScaleFactor: 3,
        points: release.placedCount,
        frames,
        timings,
        sharpness,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
