// What a reader is told: every number and sentence comes from the release.
import { expect, test } from "@playwright/test";
import { mapState, openAbout, openAtlas, settled } from "./helpers.js";
import { isPlacedRow, readBuiltRelease } from "./release.js";

const release = readBuiltRelease();
const count = (n: number) => n.toLocaleString("en");

test("says what the map is, with the release's own numbers", async ({ page }) => {
  await openAtlas(page);
  await openAbout(page);
  await expect(page.getByTestId("what-this-is")).toContainText(
    `${count(release.placedCount)} of the ${count(release.rowCount)} reviewed human proteins`,
  );
  await expect(page.getByTestId("what-this-is")).toContainText("similar sequences");
});

test("keeps the sample notice on screen, word for word from the manifest", async ({ page }) => {
  await openAtlas(page);
  expect(release.manifest.sample).toBe(true);
  await expect(page.getByTestId("sample-notice")).toHaveText(release.manifest.sample_notice ?? "");
});

test("shows every limit sentence of the release where the map is", async ({ page }) => {
  await openAtlas(page);
  await openAbout(page);
  await page.getByText("Method and limits", { exact: true }).click();
  const trust = page.getByTestId("trust");
  await expect(trust).toContainText("Positions are predicted, not measured");
  for (const sentence of release.manifest.limits) await expect(trust).toContainText(sentence);
});

test("states the unplaced proteins and each one's reason", async ({ page }) => {
  await openAtlas(page);
  await openAbout(page);
  const missing = release.rowCount - release.placedCount;
  const section = page.getByTestId("unplaced");
  const toggle = section.getByRole("button", { name: `${missing} proteins are not on the map` });
  await expect(toggle).toBeVisible();
  await toggle.click();
  const items = section.getByRole("listitem");
  await expect(items).toHaveCount(missing);
  for (const u of release.unplaced) {
    const item = items.filter({ hasText: u.accession });
    await expect(item).toContainText(u.reason);
  }
  // No reason code reaches the screen.
  await expect(section).not.toContainText(/longer_than_12000|not_in_gene_set|unexplained/);
});

test("counts the placed proteins of each class in the legend, from the data", async ({ page }) => {
  await openAtlas(page);
  const counts = new Map<number, number>();
  for (let i = 0; i < release.rowCount; i++) {
    if (isPlacedRow(release, i))
      counts.set(
        release.category[i] as number,
        (counts.get(release.category[i] as number) ?? 0) + 1,
      );
  }
  const items = page.getByTestId("legend").getByRole("listitem");
  await expect(items).toHaveCount(release.manifest.categories.length);
  for (const [i, c] of release.manifest.categories.entries()) {
    await expect(items.nth(i)).toHaveText(`${c.label}${count(counts.get(i) ?? 0)}`);
  }
  // Class identifiers stay off the screen; only their labels show.
  await expect(page.getByTestId("legend")).not.toContainText("not_classified");
});

test("credits each source with its name, version and licence", async ({ page }) => {
  await openAtlas(page);
  await openAbout(page);
  await page.getByText("Sources and licences", { exact: true }).click();
  const sources = page.getByTestId("sources");
  for (const s of Object.values(release.manifest.sources)) {
    const credit = sources.getByRole("listitem").filter({ hasText: s.name });
    await expect(credit).toContainText(`version ${s.version}`);
    await expect(credit.getByRole("link", { name: `Licence: ${s.licence}` })).toHaveAttribute(
      "href",
      s.licence_url,
    );
  }
});

test("offers the groups as a table: name or no name, size, and the terms behind the name", async ({
  page,
}) => {
  await openAtlas(page);
  await openAbout(page);
  await page.getByText(/^([\d,]+) protein groups$/).click();
  const rows = page.getByTestId("groups").locator("tbody tr");
  await expect(rows).toHaveCount(release.groups.length);
  const unnamed = release.groups.filter((g) => g.label === null).length;
  await expect(rows.filter({ hasText: "No name" })).toHaveCount(unnamed);
});

test("keeps the page small: no row per protein in the document", async ({ page }) => {
  await openAtlas(page);
  await expect(page.getByLabel("Find a protein")).toBeEnabled();
  const nodes = await page.evaluate(() => document.getElementsByTagName("*").length);
  expect(nodes).toBeLessThan(800);
});

test.describe("narrow atlas", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
  test("keeps the sample notice and half the map visible with wide text while names load", async ({
    page,
  }) => {
    let sendNames = () => {};
    const held = new Promise<void>((resolve) => {
      sendNames = resolve;
    });
    await page.route("**/proteins.*.json", async (route) => {
      await held;
      await route.continue();
    });
    const canvas = await openAtlas(page);
    await page.addStyleTag({
      content: ':root { --gc-font-sans: "Courier New", "Liberation Mono", monospace; }',
    });
    const search = page.getByRole("combobox");
    await expect(search).toBeDisabled();
    const notice = page.getByTestId("sample-notice");
    try {
      await expect(notice).toHaveText(release.manifest.sample_notice ?? "");
      await expect(notice).toBeInViewport({ ratio: 1 });
      expect((await canvas.boundingBox())?.height).toBeGreaterThan(812 / 2);
    } finally {
      sendNames();
    }
    await expect(search).toBeEnabled();
    expect((await canvas.boundingBox())?.height).toBeGreaterThan(812 / 2);
  });
  test("keeps the map and search available while a selected protein opens its evidence", async ({
    page,
  }) => {
    const canvas = await openAtlas(page);
    expect((await canvas.boundingBox())?.height).toBe(812);
    const search = page.getByRole("combobox", { name: "Find a protein" });
    await search.fill("TP53");
    await page.getByRole("option").first().tap();
    await expect(page).toHaveURL(/focus=P04637/);
    const sheet = page.getByTestId("focused");
    const heading = sheet.getByRole("heading", { name: "TP53" });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(search).toBeInViewport({ ratio: 1 });
    // At its peek the sheet names the protein; a tap on its handle brings the rest.
    const open = sheet.getByRole("link", { name: "Open protein page" });
    await expect(open).not.toBeInViewport();
    await sheet.getByRole("button", { name: /TP53$/ }).first().tap();
    await expect(sheet.getByTestId("function")).toBeInViewport();
    await expect(open).toBeInViewport();
    await expect(page.getByTestId("focus-pin")).toBeInViewport({ ratio: 1 });
    await expect(search).toBeInViewport({ ratio: 1 });
    await page.reload();
    await expect(heading).toBeInViewport({ ratio: 1 });
    await sheet.getByRole("button", { name: /^Close/ }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(page).not.toHaveURL(/focus=/);
    await expect.poll(async () => (await mapState(canvas))?.moving).toBe(false);

    const about = page.getByRole("button", { name: "About this map" });
    await about.focus();
    await page.keyboard.press("Enter");
    await page.getByText("Method and limits", { exact: true }).click();
    const methods = page.getByTestId("trust");
    for (const sentence of release.manifest.limits) {
      await expect(methods.getByText(sentence, { exact: true })).toBeVisible();
    }
    await expect(search).toBeInViewport({ ratio: 1 });
    await settled(canvas);
  });
});
