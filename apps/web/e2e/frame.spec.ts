// The frame every screen sits in: landmarks, the skip link, the theme and the type.
import { expect, type Locator, type Page, type Route, test } from "@playwright/test";
import { axeViolations, openAtlas } from "./helpers.js";

const MARK = "GenomeCanvas, the human proteome map";
const DARK_BACKGROUND = "rgb(14, 17, 19)";
const LIGHT_BACKGROUND = "rgb(245, 246, 247)";

async function focusIsInMain(page: Page) {
  return page.evaluate(() => document.querySelector("main")?.contains(document.activeElement));
}

/**
 * Whether a box's text is drawn: its picture changes once the text is made
 * transparent. Pictures come straight from Chromium, because Playwright's own
 * screenshots wait for web fonts, and this must look while they are still loading.
 */
async function isDrawn(page: Page, box: Locator) {
  const area = await box.boundingBox();
  if (area === null) return false;
  const cdp = await page.context().newCDPSession(page);
  const clip = { ...area, scale: 1 };
  const picture = async () =>
    (await cdp.send("Page.captureScreenshot", { format: "png", clip })).data;
  const paint = (color: string) =>
    box.evaluate(
      (element, value) =>
        new Promise<void>((resolve) => {
          element.style.color = value;
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
      color,
    );
  const drawn = await picture();
  await paint("transparent");
  const blank = await picture();
  await paint("");
  await cdp.detach();
  return drawn !== blank;
}

/** The colour most of the map's coloured dots are drawn in. */
async function commonestColour(page: Page, canvas: Locator) {
  const png = (await canvas.screenshot()).toString("base64");
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    const seen = new Map<string, number>();
    for (let i = 0; i < data.length; i += 4) {
      const rgb = [data[i], data[i + 1], data[i + 2]] as [number, number, number];
      if (Math.max(...rgb) - Math.min(...rgb) > 80)
        seen.set(rgb.join(), (seen.get(rgb.join()) ?? 0) + 1);
    }
    return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0];
  }, png);
}

async function backgroundOf(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

/** Bytes of each typeface file the page has fetched so far, by file name. */
async function typefaceBytes(page: Page) {
  return page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter((entry) => entry.name.endsWith(".woff2"))
      .map((entry) => ({
        file: new URL(entry.name).pathname.split("/").pop() ?? entry.name,
        bytes: (entry as PerformanceResourceTiming).encodedBodySize,
      })),
  );
}

test.describe("landmarks and the skip link", () => {
  for (const [path, skip] of [
    ["/", "Skip to the map"],
    ["/no-such-page", "Skip to the message"],
  ] as const) {
    test(`${path}: Tab reaches the skip link first, and it moves focus into the main content`, async ({
      page,
    }) => {
      if (path === "/") await openAtlas(page);
      else await page.goto(path);
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("navigation", { name: "GenomeCanvas" })).toHaveCount(1);
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("link", { name: MARK })).toHaveAttribute("href", "/");

      await page.keyboard.press("Tab");
      const link = page.getByRole("link", { name: skip });
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
      // The address holds the view; the skip link leaves it as it was.
      expect(new URL(page.url()).hash).toBe("");
      await page.keyboard.press("Tab");
      expect(await focusIsInMain(page)).toBe(true);
    });
  }

  test("the map's search sits in the bar, outside the main content", async ({ page }) => {
    await openAtlas(page);
    const search = page.getByRole("combobox", { name: "Find a protein" });
    await expect(page.getByRole("banner").getByRole("combobox")).toHaveCount(1);
    await expect(page.getByRole("main").getByRole("combobox")).toHaveCount(0);
    await expect(search).toBeEnabled();
  });

  test("a protein page starts with focus in its main content", async ({ page }) => {
    await page.goto("/p/P04637");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeFocused();
    expect(await focusIsInMain(page)).toBe(true);
    await expect(page.getByRole("banner").getByRole("link", { name: MARK })).toBeVisible();
  });
});

test.describe("the theme", () => {
  test("follows the system until the reader picks one, by keyboard, and keeps it", async ({
    page,
  }) => {
    const canvas = await openAtlas(page);
    await expect(page.getByLabel("Find a protein")).toBeEnabled();
    expect(await backgroundOf(page)).toBe(LIGHT_BACKGROUND);
    const theme = page.getByRole("button", { name: "Dark theme" });
    await expect(theme).toHaveAttribute("aria-pressed", "false");

    // From the top of the page: the skip link, the mark, the search, about the map, the theme.
    for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
    await expect(theme).toBeFocused();
    await canvas.evaluate((element) => element.setAttribute("data-before-theme", ""));
    const lightDots = await commonestColour(page, canvas);
    await page.keyboard.press("Enter");
    await expect(theme).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await backgroundOf(page)).toBe(DARK_BACKGROUND);
    // The map keeps its place on the page and its view, and takes the theme's colours.
    await expect(page.locator("canvas[data-before-theme]")).toHaveCount(1);
    await expect.poll(() => commonestColour(page, canvas)).not.toBe(lightDots);

    // The choice outlasts a reload and applies before the app's script runs.
    await page.route("**/assets/index-*.js", (route) => route.abort());
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
    expect(await backgroundOf(page)).toBe(DARK_BACKGROUND);
    await page.unroute("**/assets/index-*.js");
    await openAtlas(page);
    await expect(theme).toHaveAttribute("aria-pressed", "true");

    // Pressed again, the theme is the system's once more and nothing is kept.
    await theme.click();
    await expect(theme).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await page.evaluate(() => localStorage.getItem("gc-theme"))).toBeNull();
    expect(await backgroundOf(page)).toBe(LIGHT_BACKGROUND);
  });

  for (const [system, picked] of [
    ["light", "dark"],
    ["dark", "light"],
  ] as const) {
    test(`passes the accessibility audit when the reader picks ${picked} on a ${system} system`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: system });
      await page.addInitScript((theme) => localStorage.setItem("gc-theme", theme), picked);
      await openAtlas(page);
      await expect(page.getByLabel("Find a protein")).toBeEnabled();
      expect(await backgroundOf(page)).toBe(picked === "dark" ? DARK_BACKGROUND : LIGHT_BACKGROUND);
      await page.getByLabel("Find a protein").fill("a");
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("passes the accessibility audit on the page for an unknown address, in both themes", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/no-such-page");
      await expect(page.getByRole("heading", { name: "Atlas page unavailable" })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    }
  });
});

test.describe("type", () => {
  test("shows text in a fallback face while the typefaces are held back, and after they fail", async ({
    page,
  }) => {
    const held: Route[] = [];
    let refuse = false;
    await page.route("**/*.woff2", async (route) => {
      if (refuse) await route.abort("failed");
      else held.push(route);
    });
    await page.goto("/");
    const word = page.locator(".frame-wordmark");
    await expect(word).toBeVisible();
    await expect.poll(() => held.length).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.fonts.status)).toBe("loading");
    expect(await isDrawn(page, word)).toBe(true);

    // Refused outright: the faces fail and the text stays in the fallback face.
    refuse = true;
    for (const route of held.splice(0)) await route.abort("failed");
    await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe("loaded");
    expect(
      await page.evaluate(() => [...document.fonts].some((face) => face.status === "error")),
    ).toBe(true);
    expect(await isDrawn(page, word)).toBe(true);
    expect(
      await page.evaluate(() => [...document.fonts].every((face) => face.display === "swap")),
    ).toBe(true);
  });

  for (const [size, width, height] of [
    ["desktop", 1440, 900],
    ["phone", 375, 812],
  ] as const) {
    test(`loads at most 100 KB of type for the map's first view on a ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openAtlas(page);
      await expect(page.getByLabel("Find a protein")).toBeEnabled();
      await expect(page.getByTestId("group-label").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const files = await typefaceBytes(page);
      const total = files.reduce((sum, file) => sum + file.bytes, 0);
      console.log(`map first view, ${size}: ${total} bytes of type`, JSON.stringify(files));
      expect(files.length).toBeGreaterThan(0);
      expect(files.every((file) => file.bytes > 0)).toBe(true);
      expect(total).toBeLessThanOrEqual(100_000);
    });
  }

  test("reports the type a protein page loads", async ({ page }) => {
    await page.goto("/p/P04637");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeFocused();
    await page.evaluate(() => document.fonts.ready);
    const files = await typefaceBytes(page);
    const total = files.reduce((sum, file) => sum + file.bytes, 0);
    console.log(`protein page first view: ${total} bytes of type`, JSON.stringify(files));
    expect(files.some((file) => file.file.startsWith("Newsreader-Regular"))).toBe(true);
  });
});

test("serves no development page in a production build", async ({ page }) => {
  await page.goto("/dev/pieces");
  await expect(page.getByRole("heading", { name: "Atlas page unavailable" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shared pieces" })).toHaveCount(0);
});
