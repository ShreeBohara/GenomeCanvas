// What a reader is told: every number and sentence comes from the release.
import { expect, test } from "@playwright/test";
import { openAtlas } from "./helpers.js";
import { isPlacedRow, readBuiltRelease } from "./release.js";

const release = readBuiltRelease();
const count = (n: number) => n.toLocaleString("en");

test("says what the map is, with the release's own numbers", async ({ page }) => {
  await openAtlas(page);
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
  const trust = page.getByTestId("trust");
  await expect(trust).toContainText("Positions are predicted, not measured");
  for (const sentence of release.manifest.limits) await expect(trust).toContainText(sentence);
});

test("states the unplaced proteins and each one's reason", async ({ page }) => {
  await openAtlas(page);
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
  const sources = page.getByTestId("sources");
  for (const s of Object.values(release.manifest.sources)) {
    await expect(sources).toContainText(s.name);
    await expect(sources).toContainText(`version ${s.version}`);
    await expect(sources.getByRole("link", { name: `Licence: ${s.licence}` })).toHaveAttribute(
      "href",
      s.licence_url,
    );
  }
});

test("offers the groups as a table: name or no name, size, and the terms behind the name", async ({
  page,
}) => {
  await openAtlas(page);
  await page.getByText(/groups, as a table/).click();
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
