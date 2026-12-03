import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { readBuiltFile, releaseFolder } from "./release.js";

const steps = {
  p53: { accession: "P04637", heading: "Why p53 has a position" },
  titin: { accession: "Q8WZ42", heading: "Why titin has no position" },
};

type Step = keyof typeof steps;
type Profile = "atlas-sample" | "atlas-full";

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function releaseEvidence(profile: Profile) {
  const manifestBytes = readBuiltFile("manifest.json", profile);
  const manifest = JSON.parse(manifestBytes.toString()) as {
    row_count: number;
    files: Record<"points" | "proteins" | "unplaced", { path: string; sha256: string }>;
    sources: { uniprot: { name: string; version: string } };
  };
  const files = [manifest.files.proteins, manifest.files.points, manifest.files.unplaced];
  for (const { path, sha256: digest } of files) {
    expect(sha256(readBuiltFile(path, profile))).toBe(digest);
  }
  const proteins = JSON.parse(readBuiltFile(manifest.files.proteins.path, profile).toString()) as {
    rows: { accession: string; gene_symbol: string; length: number; name: string }[];
  };
  const unplaced = JSON.parse(readBuiltFile(manifest.files.unplaced.path, profile).toString()) as {
    rows: { accession: string; row: number; reason: string }[];
  };
  const points = readBuiltFile(manifest.files.points.path, profile);

  function proteinFor(step: Step) {
    const { accession } = steps[step];
    const row = proteins.rows.findIndex((protein) => protein.accession === accession);
    const protein = proteins.rows[row];
    if (!protein) throw new Error(`Missing reviewed protein ${accession}`);
    return { ...protein, row };
  }

  const p53 = proteinFor("p53");
  const titin = proteinFor("titin");
  const gap = unplaced.rows.find((entry) => entry.accession === titin.accession);
  expect(gap?.row).toBe(titin.row);
  if (!gap) throw new Error("Missing titin's unplaced entry");

  // points/1 stores little-endian x values followed by y values after a 16-byte header.
  const x = points.readFloatLE(16 + 4 * p53.row);
  const y = points.readFloatLE(16 + 4 * (manifest.row_count + p53.row));
  expect([x, y].every(Number.isFinite)).toBe(true);
  return { manifest, digest: sha256(manifestBytes), files, p53, titin, gap, x, y };
}

function stepPath(step: Step, digest: string) {
  return `/?${new URLSearchParams({ trail: "p53-titin", step, release: digest })}`;
}

function saveLink(page: Page) {
  return page.getByRole("link", { name: "Save walkthrough for offline reading", exact: true });
}

async function downloadStep(page: Page, step: Step, digest: string, testInfo: TestInfo) {
  await page.goto(stepPath(step, digest));
  await expect(page.getByRole("heading", { name: steps[step].heading })).toBeVisible();
  const save = saveLink(page);
  await expect(save).toBeVisible();
  await save.focus();
  await expect(save).toBeFocused();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.keyboard.press("Enter"),
  ]);
  expect(await download.failure()).toBeNull();
  const diskPath = testInfo.outputPath(`${step}.html`);
  await download.saveAs(diskPath);
  return { suggestedName: download.suggestedFilename(), diskPath, bytes: await readFile(diskPath) };
}

async function followFragment(page: Page, fragment: string) {
  const link = page
    .getByRole("navigation", { name: "In this walkthrough" })
    .getByRole("link")
    .and(page.locator(`a[href="${fragment}"]`));
  await expect(link).toHaveAccessibleName(/\w/);
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${fragment}$`));
  await expect(page.locator(fragment)).toBeInViewport();
}

const number = new Intl.NumberFormat("en");

export function testOfflineWalkthrough(profile: Profile) {
  test.describe(`${profile} standalone walkthrough`, () => {
    test.skip(
      profile === "atlas-full" && !existsSync(new URL("manifest.json", releaseFolder(profile))),
      `${profile} has not been built`,
    );

    test("saves the same exact evidence from either step and reads it without the atlas", async ({
      page,
      browser,
    }, testInfo) => {
      const { manifest, digest, files, p53, titin, gap, x, y } = releaseEvidence(profile);
      const first = await downloadStep(page, "p53", digest, testInfo);
      const second = await downloadStep(page, "titin", digest, testInfo);
      expect(first.suggestedName).toMatch(/p53.*titin.*\.html$/i);
      expect(first.suggestedName).toContain(digest);
      expect(second.suggestedName).toBe(first.suggestedName);
      expect(second.bytes.equals(first.bytes)).toBe(true);
      expect(first.bytes.toString()).not.toMatch(/localhost|127\.0\.0\.1|file:\/\/|\/release\//i);
      await page.close();

      const reader = await browser.newContext({ javaScriptEnabled: false, offline: true });
      try {
        const offline = await reader.newPage();
        const externalRequests: string[] = [];
        offline.on("request", (request) => {
          if (/^https?:/.test(request.url())) externalRequests.push(request.url());
        });
        await reader.route(/^https?:/, (route) => route.abort());
        await offline.goto(pathToFileURL(first.diskPath).href);
        await expect(offline.locator("script, iframe")).toHaveCount(0);

        for (const [step, protein] of [
          ["p53", p53],
          ["titin", titin],
        ] as const) {
          const section = offline.locator(`#${step}`);
          await expect(section.getByRole("heading", { name: steps[step].heading })).toBeVisible();
          await expect(section).toContainText(protein.name);
          await expect(section).toContainText(protein.gene_symbol);
          await expect(section).toContainText(protein.accession);
          await expect(section).toContainText(`${number.format(protein.length)} amino acids`);
          await expect(section).toContainText(/curated sequence/i);
          await expect(section).toContainText(`zero-based row ${number.format(protein.row)}.`);
          await expect(
            section.getByRole("link", {
              name: `Current UniProt record · ${protein.accession} (online)`,
            }),
          ).toHaveAttribute("href", `https://www.uniprot.org/uniprotkb/${protein.accession}/entry`);
        }
        await expect(offline.locator("#p53")).toContainText(/predicted position/i);
        await expect(offline.locator("#p53")).toContainText(`x ${x.toFixed(3)}, y ${y.toFixed(3)}`);
        await expect(offline.locator("#titin q")).toHaveText(gap.reason);

        await followFragment(offline, "#titin");
        await followFragment(offline, "#p53");
        await followFragment(offline, "#sources");

        const sources = offline.locator("#sources");
        await expect(sources.getByRole("heading", { name: "Evidence and sources" })).toBeVisible();
        await expect(offline.locator("body")).toContainText(
          profile === "atlas-sample" ? "Sample atlas" : "Full atlas",
        );
        await expect(sources).toContainText(manifest.sources.uniprot.name);
        await expect(sources).toContainText(manifest.sources.uniprot.version);
        await expect(
          sources.getByRole("listitem").filter({ hasText: /release manifest/i }),
        ).toContainText(digest);
        await expect(sources).toContainText(/excerpts/i);
        for (const file of files) {
          await expect(sources.getByRole("listitem").filter({ hasText: file.path })).toContainText(
            file.sha256,
          );
        }
        const hrefs = await offline
          .getByRole("link")
          .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
        expect(hrefs.filter((href) => !href?.startsWith("#")).sort()).toEqual(
          [p53, titin].map(
            ({ accession }) => `https://www.uniprot.org/uniprotkb/${accession}/entry`,
          ),
        );
        for (const viewport of [
          { width: 375, height: 812 },
          { width: 1440, height: 900 },
        ]) {
          await offline.setViewportSize(viewport);
          for (const colorScheme of ["light", "dark"] as const) {
            await offline.emulateMedia({ colorScheme });
            expect(
              await offline.locator("html").evaluate((html) => html.scrollWidth),
            ).toBeLessThanOrEqual(viewport.width);
          }
        }
        expect(externalRequests).toEqual([]);
      } finally {
        await reader.close();
      }
    });

    test("withholds the download when release evidence is unavailable", async ({ page }) => {
      const { manifest, digest } = releaseEvidence(profile);
      await page.route(
        (url) => url.pathname === `/release/${profile}/${manifest.files.unplaced.path}`,
        (route) => route.fulfill({ status: 503 }),
      );
      await page.goto(stepPath("p53", digest));
      await expect(page.getByRole("alert").filter({ hasText: /release evidence/i })).toBeVisible();
      await expect(saveLink(page)).toHaveCount(0);
    });
  });
}
