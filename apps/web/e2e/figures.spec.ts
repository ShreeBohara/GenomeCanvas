// Every number and sentence the page takes from the release must be read, not
// typed: the page is shown a release whose figures no real release has, and
// must show those. A value typed into the app would pass against the sample
// and the full release alike, and fails here.
import { expect, test } from "@playwright/test";
import { alteredRelease } from "./altered-release.js";
import { instancesDrawn, openAbout, openAtlas } from "./helpers.js";
import { readBuiltRelease } from "./release.js";

const altered = alteredRelease();
const real = readBuiltRelease();
const count = (n: number) => n.toLocaleString("en");

test.beforeEach(async ({ page }) => {
  await page.route("**/release/atlas-sample/*", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    const body = altered.files.get(name);
    const range = /^bytes=(\d+)-(\d+)$/.exec(route.request().headers().range ?? "");
    if (body === undefined) await route.fulfill({ status: 404, body: "" });
    else if (range !== null) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      await route.fulfill({
        status: 206,
        body: body.subarray(from, to + 1),
        headers: { "Content-Range": `bytes ${from}-${to}/${body.length}` },
        contentType: "application/octet-stream",
      });
    } else await route.fulfill({ status: 200, body, contentType: "application/octet-stream" });
  });
});

test("the counts on the page are the release's", async ({ page }) => {
  expect(altered.placedCount).not.toBe(real.placedCount);
  const canvas = await openAtlas(page);
  await expect.poll(() => instancesDrawn(canvas)).toBe(altered.placedCount);
  const items = page.getByTestId("legend").getByRole("listitem");
  for (const [i, n] of altered.classCounts.entries()) {
    await expect(items.nth(i)).toHaveText(`${real.manifest.categories[i]?.label}${count(n)}`);
  }
  await openAbout(page);
  await expect(page.getByTestId("what-this-is")).toContainText(
    `${count(altered.placedCount)} of the ${count(altered.rowCount)} reviewed human proteins`,
  );
  const missing = altered.rowCount - altered.placedCount;
  await expect(
    page
      .getByTestId("unplaced")
      .getByRole("button", { name: `${missing} proteins are not on the map` }),
  ).toBeVisible();
  await page.getByText(/^([\d,]+) protein groups$/).click();
  await expect(page.getByTestId("groups").locator("tbody tr")).toHaveCount(altered.groupCount);
});

test("the measured share, the method, the limits and the notice are the release's", async ({
  page,
}) => {
  await openAtlas(page);
  await expect(page.getByTestId("sample-notice")).toHaveText(altered.notice);
  await openAbout(page);
  await page.getByText("Method and limits", { exact: true }).click();
  const trust = page.getByTestId("trust");
  await expect(trust).toContainText(altered.share);
  await expect(trust).not.toContainText("53%");
  await expect(trust).toContainText(altered.method);
  for (const sentence of altered.limits) await expect(trust).toContainText(sentence);
  await expect(trust.getByRole("listitem")).toHaveCount(altered.limits.length);
});

test("a protein's closest and their similarities are the release's, and so is what they were chosen from", async ({
  page,
}) => {
  const { accession, names, similarities } = altered.closest;
  await openAtlas(page, `/?focus=${accession}`);
  const closest = page.getByTestId("closest");
  const buttons = closest.getByRole("button");
  await expect(buttons).toHaveCount(10);
  for (const [i, name] of names.entries()) {
    await expect(buttons.nth(i)).toContainText(name);
    await expect(buttons.nth(i)).toContainText(similarities[i] as string);
  }
  await expect(closest).toContainText(`this sample's own ${altered.rowCount} proteins`);
});

test("each source's name, version and licence are the release's", async ({ page }) => {
  await openAtlas(page);
  await openAbout(page);
  await page.getByText("Sources and licences", { exact: true }).click();
  const sources = page.getByTestId("sources");
  for (const s of altered.sources) {
    await expect(sources).toContainText(`${s.name}, version ${s.version}.`);
    await expect(sources.getByRole("link", { name: `Licence: ${s.licence}` })).toBeVisible();
  }
});
