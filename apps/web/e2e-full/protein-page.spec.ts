import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { exerciseProteinPages } from "../e2e/protein-page.js";
import { pinnedProteinPath, readProteinEdition, recordFrom } from "../e2e/protein-page-release.js";
import { readBuiltFile, releaseFolder } from "../e2e/release.js";

const fullBuilt = existsSync(new URL("manifest.json", releaseFolder("atlas-full")));
const sampleBuilt = existsSync(new URL("manifest.json", releaseFolder("atlas-sample")));

test.skip(!fullBuilt, "atlas-full has not been built: corepack pnpm forge:full");
exerciseProteinPages("atlas-full");

test("a full protein survives a visit to the sample edition and browser Back", async ({ page }) => {
  test.skip(!sampleBuilt, "atlas-sample has not been built: corepack pnpm forge:sample");
  const full = readProteinEdition("atlas-full");
  const sample = readProteinEdition("atlas-sample");
  const sharedAccession = "A0A024RBG1";
  const fullOnlyAccession = "P68871";
  const fullOnly = recordFrom(full, fullOnlyAccession);
  const shared = recordFrom(sample, sharedAccession);
  expect(sample.rows.some((row) => row.accession === fullOnlyAccession)).toBe(false);
  const requestPaths: string[] = [];
  page.on("request", (request) => requestPaths.push(new URL(request.url()).pathname));

  await page.goto(pinnedProteinPath(full, fullOnlyAccession));
  await expect(page.getByRole("heading", { name: fullOnly.title, level: 1 })).toBeVisible();

  // The normal full suite only publishes the full release. Supply the built
  // sample bytes at the sibling's URLs without changing the app's edition.
  await page.route(
    (url) => url.pathname.startsWith("/release/atlas-sample/"),
    async (route) => {
      const path = new URL(route.request().url()).pathname.split("/").at(-1);
      if (path === sample.manifestFile.path) {
        await route.fulfill({ contentType: "application/json", body: sample.manifestBytes });
        return;
      }
      const file = Object.values(sample.manifest.files).find((entry) => entry.path === path);
      if (file === undefined) {
        await route.fulfill({ status: 404, body: "" });
        return;
      }
      await route.fulfill({
        contentType: "application/octet-stream",
        body: readBuiltFile(file.path, sample.name),
      });
    },
  );

  await page.goto(pinnedProteinPath(sample, sharedAccession));
  await expect(page.getByRole("heading", { name: shared.title, level: 1 })).toBeVisible();
  await expect(page.getByRole("main")).toContainText(/sample/i);
  await expect(page.getByRole("link", { name: "Find in current atlas" })).toHaveAttribute(
    "href",
    `/?focus=${sharedAccession}`,
  );
  await expect(page.getByText(fullOnly.title, { exact: true })).toHaveCount(0);
  expect(requestPaths).toContain(`/release/atlas-sample/${sample.manifestFile.path}`);
  expect(requestPaths).not.toContain("/release/atlas-full/manifest.json");
  expect(requestPaths).not.toContain("/release/atlas-sample/manifest.json");

  await page.goto(pinnedProteinPath(sample, fullOnlyAccession));
  await expect(page.getByRole("heading", { name: "Protein record unavailable" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(/sample/i);
  await expect(page.getByText(shared.title, { exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { name: shared.title, level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: fullOnly.title, level: 1 })).toBeVisible();
});

test("different accessions with the same gene symbol resolve to their own records", async ({
  page,
}) => {
  const full = readProteinEdition("atlas-full");
  const first = recordFrom(full, "A2JGV3");
  const second = recordFrom(full, "P0CF51");
  expect(first.gene_symbol).not.toBeNull();
  expect(first.gene_symbol).toBe(second.gene_symbol);
  expect(first.title).not.toBe(second.title);
  expect(first.length).not.toBe(second.length);

  for (const record of [first, second]) {
    await page.goto(pinnedProteinPath(full, record.accession));
    await expect(
      page.getByRole("heading", { name: record.title, exact: true, level: 1 }),
    ).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`${record.accession}.*GenomeCanvas`));
    await expect(
      page
        .getByRole("region", { name: "Sequence length" })
        .getByText(`${record.length} amino acids`, {
          exact: true,
        }),
    ).toBeVisible();
  }
});
