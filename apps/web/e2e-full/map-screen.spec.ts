// The map screen with the whole proteome on it: what 200 proteins are too few to show.
import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { cameraOf, mapState, openAtlas, settled } from "../e2e/helpers.js";
import { mapShare, SIZES } from "../e2e/map-share.js";
import { namesOnMap, placeOf } from "../e2e/on-the-map.js";
import { type BuiltRelease, readBuiltRelease, releaseFolder } from "../e2e/release.js";

const BUILT = existsSync(new URL("manifest.json", releaseFolder("atlas-full")));
test.skip(!BUILT, "atlas-full has not been built: corepack pnpm forge:full");
const release: BuiltRelease | null = BUILT ? readBuiltRelease("atlas-full") : null;
const full = () => release as BuiltRelease;

test.use({ reducedMotion: "reduce" });

for (const [width, height] of SIZES)
  test(`the map keeps four fifths of ${width} by ${height}, with nothing and with p53 chosen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    for (const path of ["/", "/?focus=P04637"]) {
      const canvas = await openAtlas(page, path);
      await expect(page.getByRole("combobox")).toBeEnabled({ timeout: 30_000 });
      if (path !== "/") await expect(page.getByTestId("closest")).toBeAttached();
      await settled(canvas);
      await expect.poll(() => mapShare(page), path).toBeGreaterThanOrEqual(0.8);
      console.log(`${width}x${height} ${path}: ${((await mapShare(page)) * 100).toFixed(1)}%`);
    }
  });

test("over the whole map, a click takes the protein that is ringed under the pointer", async ({
  page,
}) => {
  // Forty journeys there and back.
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  const canvas = await openAtlas(page);
  await expect(page.getByRole("combobox")).toBeEnabled({ timeout: 30_000 });
  await settled(canvas);
  let tried = 0;
  let own = 0;
  for (let row = 100; row < full().rowCount && tried < 40; row += 487) {
    if (!Number.isFinite(full().x[row])) continue;
    const { x, y } = await placeOf(canvas, full(), row);
    const reachable = await page.evaluate(
      ([px, py]) => document.elementFromPoint(px, py)?.closest(".map-surface") !== null,
      [x, y] as const,
    );
    if (!reachable) continue;
    await page.mouse.move(x, y);
    await expect.poll(async () => (await mapState(canvas))?.hovered).toBeGreaterThanOrEqual(0);
    const ringed = (await mapState(canvas))?.hovered as number;
    // Where dots lie on one another, the ring says which of them the click will take.
    const [ax, ay] = [full().x[ringed] as number, full().y[ringed] as number];
    const zoom = (await cameraOf(canvas))[2];
    const away = zoom * Math.hypot(ax - (full().x[row] as number), ay - (full().y[row] as number));
    expect(away).toBeLessThan(6);
    await page.mouse.click(x, y);
    await expect(page).toHaveURL(new RegExp(`focus=${full().proteins[ringed]?.accession}`));
    if (ringed === row) own++;
    tried++;
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("focused")).toHaveCount(0);
    await page.getByRole("button", { name: "Show every protein" }).click();
    await settled(canvas);
  }
  console.log(`${own} of ${tried} were the drawn protein itself; the rest lie under another dot`);
  expect(tried).toBe(40);
});

// Proteins whose names once stood on one another, or on the dot they name.
for (const [width, height] of [
  [1440, 900],
  [375, 812],
] as const)
  for (const symbol of ["TP53", "UBAP2L", "ZNF267", "ZNF570", "SOD3", "CLCC1", "CACUL1"])
    test(`no name covers another, or the chosen dot, around ${symbol} at ${width} by ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      const row = full().proteins.findIndex((p) => p.gene_symbol === symbol);
      const canvas = await openAtlas(page, `/?focus=${full().proteins[row]?.accession}`);
      await expect(page.getByTestId("closest")).toBeAttached({ timeout: 30_000 });
      await expect(page.locator('.callout[data-shown="true"]').first()).toBeVisible();
      await settled(canvas);
      const { names, overlaps, shown } = await namesOnMap(page);
      expect(names).toBeGreaterThan(3);
      expect(overlaps).toEqual([]);
      const { x, y } = await placeOf(canvas, full(), row);
      const covering = shown.filter(
        ({ box }) => x > box.left && x < box.right && y > box.top && y < box.bottom,
      );
      expect(covering.map(({ text }) => text)).toEqual([]);
    });

for (const symbol of ["TP53", "EGFR", "BRCA1"])
  test(`every one of the closest in the open has its name beside ${symbol}'s shape`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const row = full().proteins.findIndex((p) => p.gene_symbol === symbol);
    const canvas = await openAtlas(page, `/?focus=${full().proteins[row]?.accession}`);
    const rows = page.getByTestId("closest").getByRole("listitem");
    await expect(rows).toHaveCount(10, { timeout: 30_000 });
    const before = (await cameraOf(canvas))[2];
    await page.getByRole("button", { name: "Compare shapes" }).click();
    await expect.poll(async () => (await cameraOf(canvas))[2]).toBeGreaterThan(before);
    // Drawn in software on a busy computer, the first outlines can take half a minute.
    await expect(page.locator('[data-testid="focus-pin"][data-shape="true"]')).toBeVisible({
      timeout: 60_000,
    });
    await settled(canvas);
    const inTheOpen: string[] = [];
    for (const name of await rows.locator(".closest-name").allTextContents()) {
      const at = full().proteins.findIndex((p) => p.gene_symbol === name);
      const { x, y } = await placeOf(canvas, full(), at);
      const open = await page.evaluate(
        ([px, py]) =>
          [-90, 0, 90].every((dx) =>
            document.elementFromPoint(px + dx, py)?.closest(".map-surface, .callout, .focus-pin"),
          ),
        [x, y] as const,
      );
      if (open) inTheOpen.push(name);
    }
    expect(inTheOpen.length).toBeGreaterThan(0);
    const shown = page.locator('.callout[data-shown="true"]');
    await expect
      .poll(async () => {
        const names = await shown.allTextContents();
        return inTheOpen.filter((name) => !names.includes(name));
      })
      .toEqual([]);
    expect((await namesOnMap(page)).overlaps).toEqual([]);
  });

test("the panel counts how many of p53's ten closest are among its nearest dots here", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAtlas(page, "/?focus=P04637");
  const buttons = page.getByTestId("closest").getByRole("listitem").getByRole("button");
  await expect(buttons).toHaveCount(10, { timeout: 30_000 });
  const symbols = await buttons.evaluateAll((all) => all.map((e) => e.textContent ?? ""));
  const at = full().proteins.findIndex((p) => p.accession === "P04637");
  const near = [...full().x.keys()]
    .filter((row) => row !== at && Number.isFinite(full().x[row]))
    .map((row) => ({
      row,
      away: Math.hypot(
        (full().x[row] as number) - (full().x[at] as number),
        (full().y[row] as number) - (full().y[at] as number),
      ),
    }))
    .sort((a, b) => a.away - b.away)
    .slice(0, 10)
    .map(({ row }) => full().proteins[row]?.gene_symbol);
  const both = near.filter((symbol) => symbols.some((text) => text.startsWith(String(symbol))));
  expect(both.length).toBeGreaterThan(0);
  await expect(page.getByTestId("closest")).toContainText(
    new RegExp(`${both.length} of these 10 (is|are) among its 10 nearest dots on the map`),
  );
  for (const symbol of both)
    await expect(page.locator(".closest-note")).toContainText(String(symbol));
});
