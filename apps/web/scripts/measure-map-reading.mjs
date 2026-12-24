// Cold app measurements against the local full production preview. One warm-up, then fresh contexts.
import { chromium } from "@playwright/test";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4174/");
if (!["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
  throw Error("Use a local preview");
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});

async function context() {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Network.enable");
  await devtools.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 20,
    downloadThroughput: 6_250_000,
    uploadThroughput: 6_250_000,
  });
  return page;
}

async function measureMap() {
  const page = await context();
  try {
    await page.goto(base.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => performance.getEntriesByName("gc:map-painted").length > 0);
    const search = page.getByRole("combobox", { name: "Find a protein" });
    await search.fill("P04637");
    await page.getByRole("option", { selected: true }).waitFor();
    await search.press("Enter");
    const compare = page.getByRole("button", { name: "Compare shapes" });
    await compare.waitFor();
    await compare.evaluate((el) =>
      el.addEventListener("click", () => performance.mark("compare-requested"), { once: true }),
    );
    await compare.click();
    await page.waitForFunction(
      () => (document.querySelector(".map-drawing canvas")?.mapState?.().counters.shapes ?? 0) > 0,
    );
    return await page.evaluate(() => {
      const paint = performance.getEntriesByName("gc:map-painted")[0].startTime;
      const requests = performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/release/"));
      return {
        mapPaintMs: paint,
        firstMapBodyBytes: requests
          .filter((e) => e.startTime < paint)
          .reduce((total, e) => total + e.encodedBodySize, 0),
        compareToObservedShapeMs:
          performance.now() - performance.getEntriesByName("compare-requested")[0].startTime,
        firstShapeRequestMs: requests.find((e) => e.name.includes("/shape-directory."))?.startTime,
        drawn: document.querySelector(".map-drawing canvas").mapState().counters,
      };
    });
  } finally {
    await page.close();
  }
}

async function measureRecord() {
  const page = await context();
  try {
    await page.addInitScript(() =>
      new MutationObserver((_, observer) => {
        if (!document.querySelector(".pr-identity h1")) return;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => performance.mark("record-painted")),
        );
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true }),
    );
    await page.goto(new URL("p/P04637", base).href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => performance.getEntriesByName("record-painted").length > 0);
    await page.locator(".an-function").waitFor();
    return await page.evaluate(() => ({
      firstContentfulPaintMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
      recordPaintMs: performance.getEntriesByName("record-painted")[0].startTime,
      curatedStartMs: performance
        .getEntriesByType("resource")
        .find((e) => e.name.includes("/curated."))?.startTime,
      functionObservedMs: performance.now(),
    }));
  } finally {
    await page.close();
  }
}

try {
  const runs = [];
  for (let run = 0; run < 6; run++)
    runs.push({ warmup: run === 0, map: await measureMap(), record: await measureRecord() });
  console.log(JSON.stringify({ browser: browser.version(), runs }, null, 2));
} finally {
  await browser.close();
}
