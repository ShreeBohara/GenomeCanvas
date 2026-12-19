// What the map's engine chunk costs a visitor before the map can draw: its
// size, the time to fetch, compile and run it and draw a first frame on a CPU
// slowed four times, and the transfer time its compressed bytes need on a slow
// mobile connection.
//
//   corepack pnpm --filter @genomecanvas/web run build
//   (serve apps/web/dist/client on a local port, for example vite preview)
//   node scripts/measure-engine-load.mjs http://localhost:4182/ [runs]
//
// Every run uses a fresh browser context with the cache off, so nothing compiled
// earlier is reused. In a page of the same origin that loads nothing else, it
// imports the chunk, creates a map on a 1108 × 656 canvas, gives it 20,324 points
// at fixed pseudo-random positions and draws one frame, waiting for the GPU. The
// local server sends the chunk uncompressed, so the network part is computed from
// the compressed sizes for Chrome's "Slow 4G" preset (150 ms round trip,
// 1.6 Mbit/s) instead of being emulated.
import { readFileSync } from "node:fs";
import { loadavg } from "node:os";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:4173/";
const runs = Number(process.argv[3] ?? 10);
const CLIENT = new URL("../dist/client/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL(".vite/manifest.json", CLIENT), "utf8"));
const engine = Object.values(manifest).find((chunk) => chunk.name === "engine");
if (!engine) throw new Error("no engine chunk in the build manifest");
const bytes = readFileSync(new URL(engine.file, CLIENT));
const gzip = gzipSync(bytes, { level: 9 }).length;
const brotli = brotliCompressSync(bytes, {
  params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
}).length;
const slow4g = (n) => 150 + (n * 8) / 1.6e3;

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const timings = {};
  for (const rate of [1, 4]) {
    const imports = [];
    const firstFrames = [];
    for (let i = 0; i < runs; i++) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(new URL("api/health", base).href);
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate });
      const result = await page.evaluate(async (url) => {
        const start = performance.now();
        const chunk = await import(url);
        const imported = performance.now() - start;
        // The chunk exports the engine's namespace under a minified name.
        const engine = [chunk, ...Object.values(chunk)].find(
          (value) => typeof value?.createAtlas === "function",
        );
        if (engine === undefined) throw new Error("not the engine");
        const canvas = document.createElement("canvas");
        canvas.style.cssText = "position:fixed;left:0;top:0;width:1108px;height:656px";
        document.body.append(canvas);
        const atlas = engine.createAtlas(canvas);
        atlas.setStyle({
          palette: ["#1b7a8c", "#c2410c", "#4d7c0f", "#7c3aed", "#b91c1c", "#0f766e"],
          outline: "#ffffff",
          highlight: "#111111",
        });
        atlas.resize(1108, 656, 1);
        let state = 1;
        const random = () => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return state / 4294967296;
        };
        const n = 20324;
        const x = new Float32Array(n);
        const y = new Float32Array(n);
        const category = new Uint8Array(n);
        for (let k = 0; k < n; k++) {
          x[k] = random() * 20 - 10;
          y[k] = random() * 12 - 6;
          category[k] = k % 6;
        }
        atlas.setPoints({ x, y, category });
        await atlas.measure(1);
        const drawn = performance.now() - start;
        atlas.dispose();
        return { imported, drawn };
      }, `/${engine.file}?run=${rate}-${i}`);
      imports.push(result.imported);
      firstFrames.push(result.drawn);
      await context.close();
    }
    timings[`cpu${rate}x`] = {
      importMs: { median: median(imports), min: Math.min(...imports) },
      importToFirstFrameMs: { median: median(firstFrames), min: Math.min(...firstFrames) },
    };
  }
  console.log(
    JSON.stringify(
      {
        file: engine.file,
        rawBytes: bytes.length,
        gzipBytes: gzip,
        brotliBytes: brotli,
        timings,
        slow4gTransferMs: { gzip: slow4g(gzip), brotli: slow4g(brotli) },
        loadAverage: loadavg(),
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
