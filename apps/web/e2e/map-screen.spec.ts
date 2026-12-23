// The map is the page: what covers it, what a hand or a key does to it, what
// its address carries, and what the bar finds. Each test waits for the state a
// reader ends up in, never for a frame on the way.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { axeViolations, cameraOf, mapState, openAtlas, settled, startedState } from "./helpers.js";
import { mapShare, SIZES } from "./map-share.js";
import { namesOnMap, placeOf as placeIn, standingFree } from "./on-the-map.js";
import { isPlacedRow, loneliestRow, readBuiltRelease } from "./release.js";

const release = readBuiltRelease();
const P53 = "P04637";
const receptor = release.manifest.categories.findIndex((c) => c.id === "receptor");
const count = (n: number) => n.toLocaleString("en");

test.use({ reducedMotion: "reduce" });

const bar = (page: Page) => page.getByRole("combobox", { name: "Find a protein" });
const role = (page: Page, name: string) =>
  page.getByTestId("legend").getByRole("button", { name: new RegExp(`^${name}`) });
const placeOf = (canvas: Locator, row: number) => placeIn(canvas, release, row);
const inAddress = (page: Page, key: string) => new URL(page.url()).searchParams.get(key);

const placeAndZoom = async (canvas: Locator, row: number) => ({
  ...(await placeOf(canvas, row)),
  zoom: (await cameraOf(canvas))[2],
});

/** A place on the map with nothing under it. */
async function emptyPlace(page: Page, canvas: Locator) {
  for (const [fx, fy] of [
    [0.45, 0.12],
    [0.2, 0.3],
    [0.5, 0.97],
    [0.3, 0.6],
    [0.6, 0.3],
    [0.35, 0.8],
  ] as const) {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
    const at = { x: width * fx, y: height * fy };
    const onMap = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest(".map-surface") !== null,
      at,
    );
    if (!onMap) continue;
    await page.mouse.move(at.x, at.y);
    await page.mouse.move(at.x + 1, at.y);
    if ((await startedState(canvas)).hovered === -1) return at;
  }
  throw new Error("every place tried has a protein under it");
}

test.describe("the map keeps four fifths of the window", () => {
  for (const [width, height] of SIZES) {
    for (const [what, path] of [
      ["nothing chosen", "/"],
      ["p53 chosen", `/?focus=${P53}`],
    ] as const) {
      test(`${width} by ${height}, ${what}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        const canvas = await openAtlas(page, path);
        await expect(bar(page)).toBeEnabled();
        if (path !== "/") await expect(page.getByTestId("focused")).toContainText("TP53");
        await settled(canvas);
        await expect.poll(() => mapShare(page)).toBeGreaterThanOrEqual(0.8);
      });
    }
  }
});

test.describe("zooming in on a chosen protein", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  const row = release.proteins.findIndex((p) => p.accession === P53);
  for (const [how, zoomIn] of [
    ["the button", (page: Page) => page.getByRole("button", { name: "Zoom in" }).click()],
    ["the plus key", (page: Page) => page.locator(".map-surface").press("+")],
  ] as const) {
    test(`${how} holds it in the middle of the open map`, async ({ page }) => {
      const canvas = await openAtlas(page, `/?focus=${P53}`);
      await expect(page.getByTestId("closest")).toBeVisible();
      await settled(canvas);
      const panel = await page.locator('[data-cover="panel"]').boundingBox();
      const { zoom } = await placeAndZoom(canvas, row);
      for (let i = 0; i < 4; i++) await zoomIn(page);
      await expect.poll(async () => (await placeAndZoom(canvas, row)).zoom).toBeGreaterThan(zoom);
      await settled(canvas);
      const { x, y } = await placeAndZoom(canvas, row);
      expect(Math.abs(x - (panel?.x ?? 0) / 2)).toBeLessThan(2);
      expect(Math.abs(y - 450)).toBeLessThan(2);
    });
  }
});

test.describe("letting go of a protein", () => {
  for (const [how, act] of [
    ["Escape", (page: Page) => page.keyboard.press("Escape")],
    [
      "a click on an empty place",
      async (page: Page, canvas: Locator) => {
        const { x, y } = await emptyPlace(page, canvas);
        await page.mouse.click(x, y);
      },
    ],
    [
      "the close control",
      (page: Page) =>
        page
          .getByTestId("focused")
          .getByRole("button", { name: /^Close/ })
          .click(),
    ],
  ] as const) {
    test(`${how} does it, and leaves the map where it was`, async ({ page }) => {
      const canvas = await openAtlas(page, `/?focus=${P53}&role=receptor`);
      await expect(page.getByTestId("focused")).toBeVisible();
      await settled(canvas);
      const before = await cameraOf(canvas);
      await act(page, canvas);
      await expect(page.getByTestId("focused")).toHaveCount(0);
      await expect(page.getByTestId("focus-pin")).toBeHidden();
      expect(inAddress(page, "focus")).toBeNull();
      // The filter is another choice and stays.
      expect(inAddress(page, "role")).toBe("receptor");
      await settled(canvas);
      expect((await cameraOf(canvas))[2]).toBeCloseTo(before[2], 5);
    });
  }

  test("a drag that ends on an empty place keeps it", async ({ page }) => {
    const canvas = await openAtlas(page, `/?focus=${P53}`);
    await expect(page.getByTestId("focused")).toBeVisible();
    await settled(canvas);
    const { x, y } = await emptyPlace(page, canvas);
    const before = await cameraOf(canvas);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 20, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await cameraOf(canvas))[0]).not.toBe(before[0]);
    expect(inAddress(page, "focus")).toBe(P53);
  });
});

test("a double click on a protein zooms and chooses nothing, and leaves no step behind", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  const before = await cameraOf(canvas);
  // Also where the panel opens under the pointer: this one stands at the right edge.
  const { x, y } = await placeOf(canvas, loneliestRow(release));
  expect(x).toBeGreaterThan((page.viewportSize()?.width ?? 0) - 304);
  await page.mouse.dblclick(x, y);
  await expect.poll(async () => (await cameraOf(canvas))[2]).toBeGreaterThan(before[2] * 1.5);
  // Once the map has come to rest, the address says what is left of the two presses.
  await expect.poll(() => inAddress(page, "region")).not.toBeNull();
  await expect(page.getByTestId("focused")).toHaveCount(0);
  expect(inAddress(page, "focus")).toBeNull();
});

test("a slow double click takes back the protein its first press chose", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  const before = await cameraOf(canvas);
  // The page's clock stands still between the presses, so that however long a
  // busy computer takes over the first, the second still belongs to it.
  await page.evaluate(() => {
    const now = performance.now();
    Object.defineProperty(performance, "now", { configurable: true, value: () => now });
  });
  const places = await Promise.all(
    standingFree(release, before[2]).map((row) => placeOf(canvas, row)),
  );
  const { width = 0, height = 0 } = page.viewportSize() ?? {};
  const place = places.find(
    ({ x, y }) => Math.abs(x - width / 2) < 200 && Math.abs(y - height / 2) < 200,
  );
  if (place === undefined) throw new Error("no protein stands free in the middle of the map");
  await page.mouse.click(place.x, place.y);
  await expect(page.getByTestId("focused")).toBeVisible();
  expect(inAddress(page, "focus")).not.toBeNull();
  await page.mouse.click(place.x, place.y);
  await page.evaluate(() => Reflect.deleteProperty(performance, "now"));
  await expect(page.getByTestId("focused")).toHaveCount(0);
  await expect.poll(() => inAddress(page, "focus")).toBeNull();
  await expect.poll(async () => (await cameraOf(canvas))[2]).toBeGreaterThan(before[2] * 1.5);
});

test("over the whole map, a click on a drawn protein's centre chooses that protein", async ({
  page,
}) => {
  // Many journeys there and back.
  test.slow();
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  await settled(canvas);
  const free = standingFree(release, (await cameraOf(canvas))[2]);
  let tried = 0;
  for (const row of free.filter((_, i) => i % 4 === 0)) {
    const { x, y } = await placeOf(canvas, row);
    const reachable = await page.evaluate(
      ([px, py]) => document.elementFromPoint(px, py)?.closest(".map-surface") !== null,
      [x, y] as const,
    );
    if (!reachable) continue;
    await page.mouse.move(x, y);
    // What the ring and the cursor show is what the click must take.
    await expect.poll(async () => (await mapState(canvas))?.hovered).toBe(row);
    await expect(page.locator(".map-surface")).toHaveCSS("cursor", "pointer");
    await page.mouse.click(x, y);
    await expect.poll(() => inAddress(page, "focus")).toBe(release.proteins[row]?.accession);
    tried++;
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("focused")).toHaveCount(0);
    await page.getByRole("button", { name: "Show every protein" }).click();
    await settled(canvas);
  }
  expect(tried).toBeGreaterThanOrEqual(15);
});

test("one can work by keyboard alone: choose, filter, let go, open the protein's page", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  await page.keyboard.press("/");
  await expect(bar(page)).toBeFocused();
  await page.keyboard.type("P04637");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("focused").getByRole("heading", { name: "TP53" })).toBeFocused();

  // The key is a list of buttons, reached with Tab alone.
  await page.getByRole("button", { name: /^Protein roles/ }).focus();
  await expect(page.getByTestId("legend")).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("legend")).toBeVisible();
  for (let i = 0; i < 20 && !(await role(page, "Receptor").evaluate(isFocused)); i++)
    await page.keyboard.press("Tab");
  await expect(role(page, "Receptor")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => inAddress(page, "role")).toBe("receptor");
  await expect.poll(async () => (await startedState(canvas)).roleStrengths?.[receptor]).toBe(1);

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("focused")).toHaveCount(0);
  expect(inAddress(page, "role")).toBe("receptor");

  await page.keyboard.press("/");
  await page.keyboard.type("P04637");
  await expect(page.getByRole("option").first()).toContainText("TP53");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("option", { selected: true })).toHaveText(/Open the page of TP53/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/p\/P04637/);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toContainText(
    "Cellular tumor antigen p53",
  );
});

const isFocused = (element: Element) => element === document.activeElement;

test("a link carries the protein, the roles and the part of the map to another screen", async ({
  browser,
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const canvas = await openAtlas(page, `/?focus=${P53}&role=receptor`);
  await expect(page.getByTestId("focused")).toBeVisible();
  await settled(canvas);
  expect(inAddress(page, "region")).toBeNull();
  const { x, y } = await emptyPlace(page, canvas);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 90, y + 50, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => inAddress(page, "region")).not.toBeNull();
  const { region } = await settled(canvas);
  // A drag drawn slowly can pause on its way, and the address then names that place first.
  await expect
    .poll(() => inAddress(page, "region")?.split(",").slice(0, 2).map(Number))
    .toEqual([expect.closeTo(region.x, 2), expect.closeTo(region.y, 2)]);
  const link = page.url();

  for (const [width, height] of [
    [375, 812],
    [2560, 1440],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    try {
      const reader = await context.newPage();
      const theirs = await openAtlas(reader, link);
      await expect(reader.getByTestId("focused")).toContainText("Cellular tumor antigen p53");
      await expect(reader.getByTestId("focus-pin")).toHaveText("TP53");
      const seen = (await settled(theirs)).region;
      // The same middle, and at least as much around it.
      expect(Math.abs(seen.x - region.x)).toBeLessThan(region.width * 0.02);
      expect(Math.abs(seen.y - region.y)).toBeLessThan(region.height * 0.02);
      expect(seen.width).toBeGreaterThan(region.width * 0.98);
      expect(seen.height).toBeGreaterThan(region.height * 0.98);
      const { roleStrengths } = await startedState(theirs);
      expect(roleStrengths[receptor]).toBe(1);
      expect(roleStrengths.filter((s) => s === 1)).toHaveLength(1);
      expect(reader.url()).toBe(link);
    } finally {
      await context.close();
    }
  }
});

test("Back and Forward go through choices and filters, not through moves of the map", async ({
  page,
}) => {
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  await role(page, "Receptor").click();
  await expect.poll(() => inAddress(page, "role")).toBe("receptor");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => inAddress(page, "region")).not.toBeNull();
  await settled(canvas);
  await page.goBack();
  await expect.poll(() => inAddress(page, "role")).toBeNull();
  await expect(role(page, "Receptor")).toHaveAttribute("aria-pressed", "false");
  await page.goForward();
  await expect(role(page, "Receptor")).toHaveAttribute("aria-pressed", "true");
  expect(inAddress(page, "region")).not.toBeNull();
});

test("a link to a part of the map that cannot be honoured says why", async ({ page }) => {
  const whole = await cameraOf(await openAtlas(page));
  for (const [region, words] of [
    ["over there", /does not name a part of this map/],
    ["0,0,20,20,00000000", /another edition's map, where proteins stand elsewhere/],
  ] as const) {
    const canvas = await openAtlas(page, `/?region=${encodeURIComponent(region)}`);
    await expect(page.getByTestId("refused")).toHaveText(words);
    await settled(canvas);
    expect(await cameraOf(canvas)).toEqual(whole);
  }
});

test.describe("a filter always says so where the reader is looking", () => {
  test("on a desktop, the folded key names the role and clears it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAtlas(page, `/?focus=${P53}&role=receptor`);
    await expect(page.getByTestId("focused")).toBeVisible();
    await expect(page.getByTestId("legend")).toBeHidden();
    await expect(page.getByText("Receptor only")).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Show every role" }).click();
    await expect.poll(() => inAddress(page, "role")).toBeNull();
    expect(inAddress(page, "focus")).toBe(P53);
  });

  test("on a phone, a link brings its role into sight on the strip", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openAtlas(page, "/?role=structural");
    const chosen = role(page, "Structure and movement");
    await expect(chosen).toHaveAttribute("aria-pressed", "true");
    await expect(chosen).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Show every role" })).toBeInViewport();
  });

  test("on a phone, a note over the map does while the sheet is open", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openAtlas(page, `/?focus=${P53}&role=receptor`);
    await expect(page.getByTestId("focused")).toBeVisible();
    const note = page.getByTestId("filter-note");
    await expect(note).toContainText("Receptor only");
    await expect(note).toBeInViewport({ ratio: 1 });
    await note.getByRole("button", { name: "Show every role" }).click();
    await expect.poll(() => inAddress(page, "role")).toBeNull();
    await expect(note).toHaveCount(0);
  });
});

test("pointing at a role brings it out and leaves the address alone", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  const strengths = async () => (await startedState(canvas)).roleStrengths;
  const others = async () => (await strengths()).filter((_, i) => i !== receptor);
  await role(page, "Receptor").hover();
  await expect.poll(async () => Math.max(...(await others()))).toBeLessThan(0.3);
  expect((await strengths())[receptor]).toBe(1);
  expect(new URL(page.url()).search).toBe("");
  await page.mouse.move(700, 40);
  await expect.poll(async () => Math.max(...(await others()))).toBeGreaterThan(0.45);
});

test("the key counts the proteins in view", async ({ page }) => {
  const canvas = await openAtlas(page);
  await expect(bar(page)).toBeEnabled();
  const total = release.category.filter((c, i) => c === receptor && isPlacedRow(release, i)).length;
  await expect(role(page, "Receptor")).toHaveText(`Receptor${count(total)}`);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Zoom in" }).click();
  await settled(canvas);
  const shown = async () =>
    Number(/([\d,]+)$/.exec((await role(page, "Receptor").textContent()) ?? "")?.[1]);
  await expect.poll(shown).toBeLessThan(total);
});

test.describe("a chosen protein", () => {
  test("shows its function, its backbone, its closest and one way to its page, and no sources until asked", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openAtlas(page, `/?focus=${P53}`);
    const panel = page.getByTestId("focused");
    await expect(panel.getByTestId("function")).toContainText("Curated · UniProt");
    await expect(panel.getByTestId("small-backbone")).toBeVisible();
    const closest = panel.getByTestId("closest");
    await expect(closest).toContainText("Closest by sequence");
    await expect(closest).toContainText("Predicted");
    // The ten come from the sample alone, and the panel says so.
    await expect(closest).toContainText(
      `Compared only with this sample's own ${count(release.rowCount)} proteins.`,
    );
    await expect(closest.getByRole("button")).toHaveCount(10);
    await expect(panel.getByRole("link", { name: "Open protein page" })).toHaveAttribute(
      "href",
      new RegExp(`/p/${P53}\\?`),
    );
    await expect(panel.getByRole("link", { name: P53, exact: true })).toBeHidden();
    await panel.getByText("Where this comes from").click();
    await expect(panel.getByRole("link", { name: P53, exact: true })).toHaveAttribute(
      "href",
      `https://www.uniprot.org/uniprotkb/${P53}/entry`,
    );
  });

  test("stands out: the others step back, less far than a filter sends them", async ({ page }) => {
    const canvas = await openAtlas(page);
    await expect(bar(page)).toBeEnabled();
    await settled(canvas);
    expect((await startedState(canvas)).restStrength).toBe(1);
    await page.goto(`/?focus=${P53}`);
    await expect(page.getByTestId("closest")).toBeVisible();
    await expect.poll(async () => (await startedState(canvas)).restStrength).toBe(0.5);
    const { roleStrengths } = await startedState(canvas);
    await page.goto(`/?focus=${P53}&role=receptor`);
    await expect(page.getByTestId("closest")).toBeVisible();
    await expect
      .poll(async () => Math.min(...(await startedState(canvas)).roleStrengths))
      .toBeLessThan(Math.min(...roleStrengths));
  });

  for (const [width, height] of [
    [1440, 900],
    [375, 812],
  ] as const) {
    test(`no name covers another at ${width} by ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      let named = 0;
      const rows = release.proteins.flatMap((p, i) => (isPlacedRow(release, i) ? [p] : []));
      for (const { accession } of rows.filter((_, i) => i % 24 === 0)) {
        const canvas = await openAtlas(page, `/?focus=${accession}`);
        await expect(page.getByTestId("closest")).toBeAttached();
        await expect(page.getByTestId("focus-pin")).toBeVisible();
        await settled(canvas);
        const { names, overlaps } = await namesOnMap(page);
        expect(overlaps, accession).toEqual([]);
        named += names;
      }
      expect(named).toBeGreaterThan(20);
    });
  }
});

test("an edition published before the closest list was leaves it out", async ({ page }) => {
  await page.route("**/release/atlas-sample/manifest.json", async (route) => {
    const manifest = await (await route.fetch()).json();
    delete manifest.files.closest;
    delete manifest.files["closest-pack"];
    await route.fulfill({ json: manifest });
  });
  await openAtlas(page, `/?focus=${P53}`);
  await expect(page.getByTestId("function")).toContainText("Curated · UniProt");
  await expect(page.getByTestId("focused")).not.toContainText("Closest by sequence");
  await expect(page.locator('.callout[data-shown="true"]')).toHaveCount(0);
});

test.describe("odd windows", () => {
  test("a phone held sideways shows the panel, its way on and the folded key", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const canvas = await openAtlas(page, `/?focus=${P53}`);
    const panel = page.getByTestId("focused");
    await expect(panel.getByTestId("function")).toBeVisible();
    await settled(canvas);
    await expect(panel.getByRole("link", { name: "Open protein page" })).toBeInViewport({
      ratio: 1,
    });
    const box = await page.locator('[data-cover="panel"]').boundingBox();
    expect(box?.height).toBeGreaterThan(200);
    const key = page.getByRole("button", { name: /^Protein roles/ });
    await expect(key).toBeInViewport({ ratio: 1 });
    expect((await key.boundingBox())?.height).toBeGreaterThanOrEqual(43);
  });

  test("held sideways, the words beside the map stand clear of its proteins", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const canvas = await openAtlas(page);
    await expect(bar(page)).toBeEnabled();
    await settled(canvas);
    const words = await page.getByTestId("scale-cue").boundingBox();
    if (words === null) throw new Error("the words have no box");
    let under = 0;
    for (let row = 0; row < release.rowCount; row++) {
      if (!isPlacedRow(release, row)) continue;
      const { x, y } = await placeOf(canvas, row);
      if (x > words.x && x < words.x + words.width && y > words.y && y < words.y + words.height)
        under++;
    }
    expect(under).toBeLessThanOrEqual(release.placedCount * 0.02);
  });

  for (const [width, height] of [
    [1280, 620],
    [721, 900],
  ] as const) {
    test(`at ${width} by ${height} no row of the closest is cut through`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const canvas = await openAtlas(page, `/?focus=${P53}`);
      await expect(page.getByTestId("closest")).toBeVisible();
      await settled(canvas);
      await expect
        .poll(() =>
          page.evaluate(() => {
            const actions = document.querySelector(".protein-actions")?.getBoundingClientRect();
            if (!actions) throw new Error("no way to the page");
            return [...document.querySelectorAll(".closest-list > li")].filter((row) => {
              const { top, bottom } = row.getBoundingClientRect();
              return top < actions.top - 1 && bottom > actions.top + 1;
            }).length;
          }),
        )
        .toBe(0);
    });
  }
});

test("where the panel cuts the closest short, it says how many are below", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openAtlas(page, `/?focus=${P53}`);
  const below = page.getByTestId("closest-below");
  await expect(below).toBeVisible();
  const hidden = () =>
    page.evaluate(() => {
      const foot = document.querySelector(".protein-actions")?.getBoundingClientRect().top ?? 0;
      return [...document.querySelectorAll(".closest-list > li")].filter(
        (row) => row.getBoundingClientRect().bottom > foot + 1,
      ).length;
    });
  await expect
    .poll(async () => (await below.textContent()) === `${await hidden()} more ↓`)
    .toBe(true);
  expect(await hidden()).toBeGreaterThan(0);
  await page.locator(".floating-panel-body").evaluate((body) => {
    body.scrollTop = body.scrollHeight;
  });
  await expect(below).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(hidden).toBe(0);
  await expect(below).toHaveCount(0);
});

test("every control on the map has a target of 44 pixels", async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [375, 812],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const path of ["/", `/?focus=${P53}&role=receptor`]) {
      const canvas = await openAtlas(page, path);
      await expect(bar(page)).toBeEnabled();
      if (path !== "/") await expect(page.getByTestId("closest")).toBeAttached();
      await settled(canvas);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("button, summary, a, input")]
          // The skip link shows only while it has focus.
          .filter((e) => e.checkVisibility() && !e.classList.contains("skip-link"))
          .map((e) => ({ e, box: e.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 0 && box.bottom > 0 && box.top < innerHeight)
          .filter(({ box }) => box.height < 43.5 || box.width < 43.5)
          .map(({ e, box }) => `${e.textContent || e.ariaLabel}: ${box.width} by ${box.height}`),
      );
      expect(small, `${width} by ${height}, ${path}`).toEqual([]);
    }
  }
});

test.describe("the bar", () => {
  const largest = [...release.groups]
    .filter((g) => g.label !== null)
    .sort((a, b) => b.size - a.size)[0];
  const label = largest?.label as string;

  test("finds a region by its name, goes there and names it", async ({ page }) => {
    const canvas = await openAtlas(page);
    await expect(bar(page)).toBeEnabled();
    const whole = await settled(canvas);
    await bar(page).fill(label);
    const first = page.getByRole("group", { name: "On the map" }).getByRole("option").first();
    await expect(first).toContainText(label);
    await expect(first).toContainText(`Region of ${count(largest?.size ?? 0)} proteins`);
    await expect(first).toContainText("Predicted");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect.poll(() => inAddress(page, "region")).not.toBeNull();
    const { region } = await settled(canvas);
    expect(region.width).toBeLessThan(whole.region.width);
    await expect(
      page.getByTestId("group-label").filter({ hasText: label, visible: true }),
    ).toHaveCount(1);
    const at = largest?.place.at ?? [0, 0];
    expect(Math.abs(at[0] - region.x)).toBeLessThan(region.width / 2);
    expect(Math.abs(at[1] - region.y)).toBeLessThan(region.height / 2);
  });

  test("finds a role by its name and brings it out", async ({ page }) => {
    const canvas = await openAtlas(page);
    await expect(bar(page)).toBeEnabled();
    await bar(page).fill("Receptor");
    await expect(page.getByRole("option", { selected: true })).toContainText("Role");
    await page.keyboard.press("Enter");
    await expect.poll(() => inAddress(page, "role")).toBe("receptor");
    await expect.poll(async () => (await startedState(canvas)).roleStrengths[receptor]).toBe(1);
    await expect(role(page, "Receptor")).toHaveAttribute("aria-pressed", "true");
  });

  for (const [width, height] of [
    [1440, 900],
    [375, 812],
  ] as const) {
    test(`shows the region it found without scrolling at ${width} by ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openAtlas(page);
      await expect(bar(page)).toBeEnabled();
      const region = page
        .getByRole("option")
        .filter({ hasText: "Serine/threonine-protein kinase" });
      const inSight = () =>
        region.filter({ hasText: "Region of" }).evaluate((row) => {
          const edge = row.closest("[role=listbox]")?.getBoundingClientRect().bottom ?? 0;
          return row.getBoundingClientRect().bottom <= edge + 1;
        });
      // A word of its name, and then only the start of one.
      await bar(page).fill("kinase");
      await expect(page.getByRole("option", { selected: true })).toContainText("Region of");
      await expect.poll(inSight).toBe(true);
      await bar(page).fill("kin");
      await expect(page.getByRole("group", { name: "More proteins" })).toBeAttached();
      await expect(page.getByRole("option", { selected: true })).not.toContainText("Region of");
      await expect.poll(inSight).toBe(true);
    });
  }

  test("a protein's own symbol comes before every place", async ({ page }) => {
    await openAtlas(page);
    await expect(bar(page)).toBeEnabled();
    await bar(page).fill("TP53");
    await expect(page.getByRole("option", { selected: true })).toContainText(P53);
    await page.keyboard.press("Enter");
    await expect.poll(() => inAddress(page, "focus")).toBe(P53);
  });

  for (const key of ["/", process.platform === "darwin" ? "Meta+k" : "Control+k"]) {
    test(`${key} opens it with what can be done, and nothing is chosen until the reader moves`, async ({
      page,
    }) => {
      const canvas = await openAtlas(page, "/?role=receptor");
      await expect(bar(page)).toBeEnabled();
      const whole = await settled(canvas);
      for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Zoom in" }).click();
      await expect.poll(() => inAddress(page, "region")).not.toBeNull();
      await page.keyboard.press(key);
      await expect(bar(page)).toBeFocused();
      const options = page.getByRole("option");
      await expect(options).toHaveText([/Show every protein/, /Show every role/]);
      await expect(page.getByRole("option", { selected: true })).toHaveCount(0);
      await page.keyboard.press("Enter");
      expect(inAddress(page, "region")).not.toBeNull();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect.poll(() => inAddress(page, "region")).toBeNull();
      expect((await settled(canvas)).region.width).toBeCloseTo(whole.region.width, 3);
      expect(inAddress(page, "role")).toBe("receptor");
      await page.keyboard.press(key);
      await page.keyboard.type("every role");
      await page.keyboard.press("Enter");
      await expect.poll(() => inAddress(page, "role")).toBeNull();
    });
  }

  test("focus that a reader did not ask for shows nothing over the map", async ({ page }) => {
    await openAtlas(page);
    await expect(bar(page)).toBeEnabled();
    await bar(page).focus();
    await expect(page.getByRole("option")).toHaveCount(0);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [width, height] of [
    [1440, 900],
    [375, 812],
  ] as const) {
    test(`passes the accessibility audit in the ${colorScheme} theme at ${width} by ${height}, with a protein chosen and with the bar open`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height });
      const canvas = await openAtlas(page, `/?focus=${P53}&role=receptor`);
      await expect(page.getByTestId("closest")).toBeAttached();
      await settled(canvas);
      expect(await axeViolations(page), "a protein chosen").toEqual([]);
      await page.keyboard.press("/");
      await expect(page.getByRole("option").first()).toBeVisible();
      expect(await axeViolations(page), "the bar open").toEqual([]);
      await bar(page).fill("receptor");
      await expect(page.getByRole("group", { name: "Proteins" })).toBeVisible();
      expect(await axeViolations(page), "places and proteins found").toEqual([]);
    });
  }
}

test.describe("the walkthrough", () => {
  for (const [width, height] of [
    [1440, 900],
    [375, 812],
  ] as const) {
    test(`keeps its way out and a key to the colours in reach at ${width} by ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openAtlas(page);
      await page.getByRole("link", { name: /Follow p53 and titin/ }).click();
      await expect(page.getByRole("heading", { name: "Why p53 has a position" })).toBeVisible();
      const close = page.getByRole("button", { name: "Close the walkthrough" });
      await expect(close).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
      await page.getByText("Protein roles", { exact: true }).click();
      await expect(page.getByTestId("legend")).toContainText("Receptor");
      await expect(close).toBeInViewport({ ratio: 1 });
      await close.click();
      await expect(page.getByRole("heading", { name: "Why p53 has a position" })).toHaveCount(0);
      expect(new URL(page.url()).search).toBe("");
    });
  }
});
