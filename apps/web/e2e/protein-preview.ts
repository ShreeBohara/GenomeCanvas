import { type Page, expect, test } from "@playwright/test";
import {
  type EditionName,
  type ExpectedRecord,
  type ProteinEdition,
  pinnedProteinPath,
  readProteinEdition,
  recordFrom,
} from "./protein-page-release.js";

export const CRAWLER = "Twitterbot/1.0";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function previewMeta(page: Page, type: "name" | "property", key: string): Promise<string> {
  const tag = page.locator(`head meta[${type}="${key}"]`);
  await expect(tag).toHaveCount(1);
  const content = await tag.getAttribute("content");
  if (content === null) throw new Error(`${key} is missing its content attribute`);
  return content;
}

export async function expectProteinPreview(
  page: Page,
  path: string,
  edition: ProteinEdition,
  record: ExpectedRecord,
) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-type"]).toMatch(/^text\/html\b/);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page.locator("#root")).toBeEmpty();

  await expect(page.locator("head title")).toHaveCount(1);
  const title = await page.title();
  expect(title).toContain(record.title);
  expect(title).toContain(record.accession);
  const atlas = edition.manifest.sample ? /sample atlas/i : /full atlas/i;
  for (const socialTitle of [
    await previewMeta(page, "property", "og:title"),
    await previewMeta(page, "name", "twitter:title"),
  ]) {
    expect(socialTitle).toContain(record.title);
    expect(socialTitle).toMatch(atlas);
  }

  for (const description of [
    await previewMeta(page, "name", "description"),
    await previewMeta(page, "property", "og:description"),
    await previewMeta(page, "name", "twitter:description"),
  ]) {
    expect(description).toMatch(atlas);
    expect(description).toMatch(/UniProt/i);
    expect(description).toContain(edition.manifest.sources.uniprot.version);
  }

  const expectedUrl = new URL(path, page.url()).href;
  expect(await previewMeta(page, "property", "og:url")).toBe(expectedUrl);
  expect(await previewMeta(page, "property", "og:type")).toBe("website");
  const canonical = page.locator('head link[rel="canonical"]');
  await expect(canonical).toHaveCount(1);
  await expect(canonical).toHaveAttribute("href", expectedUrl);
  expect(page.url()).toBe(expectedUrl);
  expect(await previewMeta(page, "name", "twitter:card")).toBe("summary");
  const imageUrl = new URL("/protein-preview-mark.png", expectedUrl).href;
  expect(await previewMeta(page, "property", "og:image")).toBe(imageUrl);
  expect(await previewMeta(page, "name", "twitter:image")).toBe(imageUrl);
  const image = await page.request.get(imageUrl, { maxRedirects: 0 });
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toMatch(/^image\/png\b/);
  expect((await image.body()).subarray(0, PNG_SIGNATURE.length)).toEqual(PNG_SIGNATURE);
}

export async function expectUnavailablePreview(page: Page, path: string, status: 400 | 404) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(status);
  expect(response?.headers()["content-type"]).toMatch(/^text\/html\b/);
  expect(response?.request().redirectedFrom()).toBeNull();
  await expect(page.locator("#root")).toBeEmpty();
  await expect(page.locator('script[type="module"][src]')).toHaveCount(1);
  await expect(page.locator('head meta[property="og:url"]')).toHaveCount(0);
  await expect(page.locator('head meta[name="twitter:card"]')).toHaveCount(0);
}

export function exerciseProteinPreviews(name: EditionName) {
  test.describe("link-preview crawler", () => {
    test.use({ javaScriptEnabled: false, userAgent: CRAWLER });

    test("the current record has first-response metadata", async ({ page }) => {
      const edition = readProteinEdition(name);
      const record = recordFrom(edition, name === "atlas-sample" ? "P38398" : "A0A1B0GTH6");
      expect(record.position).not.toBeNull();
      await expectProteinPreview(page, `/p/${record.accession}`, edition, record);
    });

    test("an unplaced record has first-response metadata for its exact edition", async ({
      page,
    }) => {
      const edition = readProteinEdition(name);
      const unplaced = edition.unplacedRows[0];
      if (unplaced === undefined) throw new Error(`${name} has no unplaced test case`);
      const record = recordFrom(edition, unplaced.accession);
      expect(record.position).toBeNull();
      await expectProteinPreview(
        page,
        pinnedProteinPath(edition, record.accession),
        edition,
        record,
      );
    });

    test("missing records and invalid addresses keep the interactive shell", async ({ page }) => {
      const edition = readProteinEdition(name);
      const missingAccession = "A0A000";
      expect(edition.rows.some((record) => record.accession === missingAccession)).toBe(false);
      await expectUnavailablePreview(page, `/p/${missingAccession}`, 404);
      await expectUnavailablePreview(page, "/p/not-an-accession", 400);
      await expectUnavailablePreview(page, `/p/P38398?edition=${name}&release=invalid`, 400);
      await expectUnavailablePreview(
        page,
        `/p/P38398?edition=${name}&release=${"0".repeat(64)}`,
        404,
      );
    });

    test("the first-byte range keeps the preview head and HEAD has no body", async ({
      request,
    }) => {
      const recordPath = "/p/P38398";
      const full = await request.get(recordPath, { maxRedirects: 0 });
      expect(full.status()).toBe(200);
      const complete = await full.body();
      const headers = full.headers();
      if (headers["content-length"] !== undefined) {
        expect(Number(headers["content-length"])).toBe(complete.length);
      }
      const shell = await request.get("/");
      const shellTag = shell.headers().etag;
      if (shellTag !== undefined) expect(headers.etag).not.toBe(shellTag);

      const lastByte = 1535;
      const ranged = await request.get(recordPath, {
        headers: { Range: `bytes=0-${lastByte}` },
        maxRedirects: 0,
      });
      const rangeBody = await ranged.body();
      expect(ranged.status()).toBe(206);
      const end = Math.min(lastByte, complete.length - 1);
      expect(ranged.headers()["content-range"]).toBe(`bytes 0-${end}/${complete.length}`);
      expect(rangeBody).toEqual(complete.subarray(0, end + 1));
      const firstBytes = rangeBody.toString("utf8");
      expect(firstBytes).toContain("og:title");
      expect(firstBytes).toContain("twitter:title");

      const head = await request.head(recordPath, { maxRedirects: 0 });
      expect(head.status()).toBe(200);
      expect(head.headers()["content-type"]).toBe(headers["content-type"]);
      expect((await head.body()).length).toBe(0);
    });
  });

  test("a normal browser opens the interactive protein from the same URL", async ({ page }) => {
    const edition = readProteinEdition(name);
    const record = recordFrom(edition, "P38398");
    const response = await page.goto(pinnedProteinPath(edition, record.accession));
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: record.title, exact: true }),
    ).toBeVisible();
    const sequence = page.getByRole("region", { name: "Sequence length" });
    await expect(
      sequence.getByText(`${record.length.toLocaleString("en-US")} amino acids`, { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Find in current atlas" })).toBeVisible();
  });
}
