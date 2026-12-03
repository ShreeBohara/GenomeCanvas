import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { pinnedProteinPath, readProteinEdition, recordFrom } from "../e2e/protein-page-release.js";
import {
  CRAWLER,
  exerciseProteinPreviews,
  expectProteinPreview,
  expectUnavailablePreview,
} from "../e2e/protein-preview.js";
import { releaseFolder } from "../e2e/release.js";

const fullBuilt = existsSync(new URL("manifest.json", releaseFolder("atlas-full")));
const sampleBuilt = existsSync(new URL("manifest.json", releaseFolder("atlas-sample")));

test.skip(!fullBuilt, "atlas-full has not been built: corepack pnpm forge:full");
exerciseProteinPreviews("atlas-full");

test.describe("a crawler follows edition pins across releases", () => {
  test.use({ javaScriptEnabled: false, userAgent: CRAWLER });

  test("a full manifest hash under the sample edition does not identify a protein", async ({
    page,
  }) => {
    const full = readProteinEdition("atlas-full");
    const record = recordFrom(full, "P38398");
    const wrongEdition = new URLSearchParams({
      edition: "atlas-sample",
      release: full.manifestFile.hash,
    });
    await expectUnavailablePreview(page, `/p/${record.accession}?${wrongEdition}`, 404);
  });

  test("the same accession resolves to its pinned sample edition from a full build", async ({
    page,
    request,
  }) => {
    test.skip(!sampleBuilt, "atlas-sample has not been built: corepack pnpm forge:sample");
    const sample = readProteinEdition("atlas-sample");
    const published = await request.get(`/release/${sample.name}/${sample.manifestFile.path}`);
    test.skip(published.status() === 404, "the sample edition is absent from local R2");
    expect(published.status()).toBe(200);

    const full = readProteinEdition("atlas-full");
    const accession = "P38398";
    await expectProteinPreview(page, `/p/${accession}`, full, recordFrom(full, accession));
    await expectProteinPreview(
      page,
      pinnedProteinPath(sample, accession),
      sample,
      recordFrom(sample, accession),
    );
  });
});
