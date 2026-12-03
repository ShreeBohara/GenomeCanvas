import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const folder = resolve(process.argv[2]);
const app = resolve(process.env.STUDY_WEB_ROOT || "apps/web", "package.json");
const { chromium } = createRequire(app)("@playwright/test");
const backend = process.argv[3] || "metal";
if (!["metal", "swiftshader"].includes(backend)) throw Error("Unsupported backend");
const browser = await chromium.launch({
  ...(backend === "metal" ? { channel: "chrome" } : {}),
  args: ["--use-gl=angle", "--use-angle=" + backend],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (e) => console.error(e.message));
  // Only files created by prepare.py or the adjacent HTML are served.
  await page.route("http://study.local/**", async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!name)
      return route.fulfill({
        contentType: "text/html",
        body: await readFile(new URL("study.html", import.meta.url)),
      });
    if (!["points.bin", "summary.json", "xyz32.bin", "xyz64.bin", "rows.bin"].includes(name))
      return route.abort();
    await route.fulfill({ body: await readFile(resolve(folder, name)) });
  });
  await page.goto("http://study.local/");
  await page.waitForFunction(() => !!window.study);
  const header = { browser: browser.version(), ...(await page.evaluate(() => window.backend)) };
  const rows = [];
  console.log(header);
  for (const view of ["all", "near"]) {
    for (const vertices of [0, 32, 64]) {
      const row = await page.evaluate(([k, v]) => window.study(k, v), [vertices, view]);
      console.log(JSON.stringify(row));
      rows.push(row);
      if (view === "near")
        await page.screenshot({ path: resolve(folder, "near-" + vertices + ".png") });
    }
  }
  await writeFile(
    resolve(folder, backend + ".json"),
    JSON.stringify({ header, rows }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
