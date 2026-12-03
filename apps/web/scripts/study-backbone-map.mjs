// Offline visual study. The only DOM modifications live in this disposable Chromium page.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { loadMap, loadProteinIndex, loadStructureRecord } from "@genomecanvas/query";

const origin = new URL(process.argv[2] ?? "http://localhost:5173").origin;
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname))
  throw Error("Use a local full-atlas preview");
const folder = new URL("/release/atlas-full/", origin);
const accession = "P04637";
const map = await loadMap(folder);
if (map.manifest.sample || (process.argv[3] && map.manifest.sha256 !== process.argv[3]))
  throw Error("Atlas edition mismatch");
const proteins = await loadProteinIndex(folder, map.manifest);
const row = proteins.findIndex((p) => p.accession === accession);
const record = await loadStructureRecord(folder, map.manifest, row, proteins[row]);
if (record.status !== "single") throw Error("Retain the ordinary map point for this record");
const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  await page.goto(`${origin}/p/${accession}?edition=atlas-full&release=${map.manifest.sha256}`);
  const backbone = page.locator(".bb-plate canvas");
  await backbone.waitFor();
  const diameters = [32, 64];
  const bitmaps = [];
  for (const diameter of diameters) {
    // Let the actual residue renderer paint at marker size, including its minimum stroke width.
    await page.addStyleTag({
      content: `.bb-orbit canvas {width:${diameter}px; height:${diameter}px}`,
    });
    await page.waitForFunction((size) => {
      const canvas = document.querySelector(".bb-plate canvas");
      return (
        canvas?.width === size &&
        canvas.height === size &&
        canvas
          .getContext("2d")
          .getImageData(0, 0, size, size)
          .data.some((v, i) => i % 4 === 3 && v > 0)
      );
    }, diameter);
    bitmaps.push(await backbone.evaluate((canvas) => canvas.toDataURL()));
  }
  const response = page.waitForResponse(
    (res) => res.url() === new URL("manifest.json", folder).href,
  );
  await page.goto(`${origin}/?focus=${accession}`);
  if (
    createHash("sha256")
      .update(await (await response).body())
      .digest("hex") !== map.manifest.sha256
  )
    throw Error("Map and model editions differ");
  const canvas = page.locator(".map-drawing canvas"),
    pin = page.getByTestId("focus-pin");
  await pin.waitFor();
  if ((await pin.textContent()) !== "TP53") throw Error("Map focus differs");
  // Zoom around the selected protein, preserving the camera's actual insets and neighbours.
  const projected = async () => {
    const box = await canvas.boundingBox();
    const [cx, cy, zoom] = (await canvas.getAttribute("data-camera")).split(",").map(Number);
    return {
      x: box.x + box.width / 2 + (map.points.x[row] - cx) * zoom,
      y: box.y + box.height / 2 - (map.points.y[row] - cy) * zoom,
      zoom,
    };
  };
  const start = await projected();
  await page.mouse.move(start.x, start.y);
  await page.mouse.wheel(0, -600);
  await page.waitForFunction(
    (old) =>
      Number(document.querySelector(".map-drawing canvas").dataset.camera.split(",")[2]) > old,
    start.zoom,
  );
  await page.mouse.move(0, 0);
  const point = await projected();
  const label = await pin.boundingBox();
  if (
    (await pin.getAttribute("data-flip")) === "true" ||
    Math.abs(label.x - point.x - 14) > 1 ||
    Math.abs(label.y + label.height / 2 - point.y) > 1
  )
    throw Error("Projection disagrees with the live focus pin");
  const crop = {
    x: Math.round(point.x) - 210,
    y: Math.round(point.y) - 140,
    width: 420,
    height: 280,
  };
  await page.addStyleTag({ content: ".focus-pin::before {display:none}" });
  const panels = [],
    overlap = [];
  for (const [i, diameter] of diameters.entries()) {
    await page.evaluate(
      ({ point, bitmap, diameter }) => {
        document.querySelector("#study-backbone")?.remove();
        const glyph = document.createElement("div");
        glyph.id = "study-backbone";
        Object.assign(glyph.style, {
          position: "fixed",
          zIndex: "4",
          left: `${point.x - diameter / 2}px`,
          top: `${point.y - diameter / 2}px`,
          width: `${diameter}px`,
          height: `${diameter}px`,
          borderRadius: "50%",
          border: "1px solid #b3c5c2",
          backgroundColor: "#1c292c",
          backgroundImage: `url(${bitmap})`,
          backgroundSize: "100% 100%",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          pointerEvents: "none",
        });
        document.body.append(glyph);
        document.querySelector(".focus-pin").style.translate = `${diameter / 2 - 4}px 0`;
      },
      { point, bitmap: bitmaps[i], diameter },
    );
    panels.push(
      `data:image/png;base64,${(await page.screenshot({ clip: crop })).toString("base64")}`,
    );
    overlap.push(
      proteins.filter(
        (_, i) =>
          i !== row &&
          Math.hypot(map.points.x[i] - map.points.x[row], map.points.y[i] - map.points.y[row]) *
            point.zoom <
            diameter / 2,
      ).length,
    );
  }
  const webp = await page.evaluate(
    async ({ panels, source }) => {
      const sheet = document.createElement("canvas");
      sheet.width = 884;
      sheet.height = 415;
      const g = sheet.getContext("2d");
      g.fillStyle = "#fffefa";
      g.fillRect(0, 0, sheet.width, sheet.height);
      g.fillStyle = "#252923";
      g.font = "30px Georgia";
      g.fillText("p53 on the protein map", 16, 40);
      g.fillStyle = "#565e54";
      g.font = "14px system-ui";
      g.fillText(`Predicted backbone · ${source} · P04637`, 16, 67);
      for (const [i, diameter] of [32, 64].entries()) {
        const x = 16 + i * 432;
        g.fillStyle = "#252923";
        g.font = "600 14px system-ui";
        g.fillText(`${diameter} px marker`, x, 99);
        const image = new Image();
        image.src = panels[i];
        await image.decode();
        g.drawImage(image, x, 110);
      }
      return sheet.toDataURL("image/webp", 0.95).split(",")[1];
    },
    { panels, source: `${record.source.name} ${record.source.version}` },
  );
  const out = new URL("../../../docs/build/visuals/structures/", import.meta.url);
  await mkdir(out, { recursive: true });
  await writeFile(new URL("map-marker-study.webp", out), Buffer.from(webp, "base64"));
  console.log(
    JSON.stringify(
      {
        edition: map.manifest.sha256,
        row,
        model: record.models[0].sha256,
        startZoom: start.zoom,
        point,
        neighboursUnderMarker: overlap,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
