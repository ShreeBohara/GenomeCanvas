import { expect, type Locator, type Page, test } from "@playwright/test";
import { axeViolations, openAtlas } from "./helpers.js";
import {
  alteredLength,
  digest,
  type EditionName,
  type ExpectedRecord,
  type ProteinEdition,
  pinnedProteinPath,
  readProteinEdition,
  recordFrom,
} from "./protein-page-release.js";

const ordinaryAccession = "A0A024RBG1";
const unplacedAccession = "P01858";
const unknownAccession = "P00000";
const count = (value: number) => value.toLocaleString("en-US");

function descriptionValue(scope: Locator, term: string) {
  return scope
    .locator("dt", { hasText: new RegExp(`^${term}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

async function expectArticle(page: Page, record: ExpectedRecord) {
  const main = page.getByRole("main");
  const heading = main.getByRole("heading", { level: 1, name: record.title, exact: true });
  await expect(heading).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(`${record.accession}.*GenomeCanvas`));
  await expect(descriptionValue(main, "UniProt accession")).toHaveText(record.accession);
  await expect(page.getByRole("application", { name: /^Map of / })).toHaveCount(0);
  return main;
}

async function expectComparison(main: Locator, record: ExpectedRecord, rowCount: number) {
  const sequence = main.getByRole("region", { name: "Sequence length" });
  await expect(
    sequence.getByText(`${count(record.length)} amino acids`, { exact: true }),
  ).toBeVisible();
  for (const [term, expected] of Object.entries(record.comparison)) {
    await expect(descriptionValue(sequence, term)).toHaveText(count(expected));
  }
  await expect(sequence).toContainText(`all ${count(rowCount)} curated canonical sequence lengths`);
  await expect(sequence).toContainText("The same-length count includes this protein.");
}

function sourceLink(scope: Locator | Page, name: string) {
  return scope.getByRole("link", { name, exact: true });
}

async function expectSource(
  main: Locator,
  edition: EditionName,
  name: string,
  file: { path: string; hash: string },
) {
  const link = sourceLink(main, name);
  await expect(link).toBeVisible();
  expect(new URL((await link.getAttribute("href")) ?? "", link.page().url()).pathname).toBe(
    `/release/${edition}/${file.path}`,
  );
  const item = main.getByRole("listitem").filter({ has: sourceLink(main.page(), name) });
  await expect(item.getByText(file.path, { exact: true })).toBeVisible();
  await expect(item.getByText(file.hash, { exact: true })).toBeVisible();
}

async function expectEvidence(main: Locator, edition: ProteinEdition, record: ExpectedRecord) {
  await expect(main.getByRole("heading", { name: "Evidence and sources" })).toBeVisible();
  await expect(main).toContainText(edition.manifest.sources.uniprot.attribution);
  await expect(descriptionValue(main, "UniProt release")).toHaveText(
    edition.manifest.sources.uniprot.version,
  );
  await expect(
    main.getByText(`Zero-based protein row ${count(record.row)}`, { exact: true }),
  ).toBeVisible();
  await expect(sourceLink(main, "Current UniProt entry")).toHaveAttribute(
    "href",
    `https://www.uniprot.org/uniprotkb/${record.accession}/entry`,
  );
  await expectSource(main, edition.name, "Release manifest", edition.manifestFile);
  await expectSource(main, edition.name, "Protein index", edition.proteins);
  if (record.missing === undefined) {
    await expectSource(main, edition.name, "Map positions", edition.points);
  } else {
    await expectSource(main, edition.name, "Unplaced proteins", edition.unplaced);
  }
}

async function expectUnavailable(page: Page, previous: ExpectedRecord) {
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: "Protein record unavailable", level: 1 }),
  ).toBeFocused();
  await expect(page).toHaveTitle(/Protein record unavailable.*GenomeCanvas/);
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(main.getByRole("heading", { name: previous.title })).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "Evidence and sources" })).toHaveCount(0);
  await expect(sourceLink(main, "Return to current atlas")).toHaveAttribute("href", "/");
  await expect(page.locator("canvas")).toHaveCount(0);
}

async function focusByTab(page: Page, link: Locator) {
  await expect(link).toBeVisible();
  const visited = await page.evaluateHandle(() => new Set<Element>());
  try {
    while (
      await link.evaluate((target, seen) => {
        const active = document.activeElement;
        if (!active || active === target || seen.has(active)) return false;
        seen.add(active);
        return true;
      }, visited)
    ) {
      await page.keyboard.press("Tab");
    }
  } finally {
    await visited.dispose();
  }
  await expect(link).toBeFocused();
}

export function exerciseProteinPages(name: EditionName) {
  test("opens the selected accession from atlas search, then reloads and returns to the map", async ({
    page,
  }) => {
    const edition = readProteinEdition(name);
    const record = recordFrom(edition, ordinaryAccession);
    expect(record.comparison["Same length"]).toBeGreaterThan(1);
    await openAtlas(page);
    const search = page.getByRole("combobox", { name: "Find a protein" });
    await expect(search).toBeEnabled({ timeout: 30_000 });
    await search.fill(record.accession);
    await expect(page.getByRole("option", { selected: true })).toContainText(record.accession);
    await search.press("Enter");
    await expect(page).toHaveURL(new RegExp(`[?&]focus=${record.accession}$`));

    const open = sourceLink(page.getByTestId("focused"), "Open protein page");
    const pinned = pinnedProteinPath(edition, record.accession);
    await expect(open).toHaveAttribute("href", pinned);
    await focusByTab(page, open);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new URL(pinned, page.url()).href);
    const main = await expectArticle(page, record);
    await expect(main.getByRole("heading", { level: 1 })).toBeFocused();
    if (record.gene_symbol === null)
      throw new Error("the ordinary protein must have a gene symbol");
    await expect(descriptionValue(main, "Gene symbol")).toHaveText(record.gene_symbol);
    await expect(main.getByText("Curated sequence", { exact: true })).toBeVisible();
    await expect(main.getByText("Predicted position", { exact: true })).toBeVisible();
    if (record.position === null) throw new Error("the ordinary protein must have a map position");
    await expect(main.getByRole("heading", { name: "Map position" })).toBeVisible();
    await expect(descriptionValue(main, "x")).toHaveText(record.position.x.toFixed(3));
    await expect(descriptionValue(main, "y")).toHaveText(record.position.y.toFixed(3));
    await expectComparison(main, record, edition.rows.length);
    await expectEvidence(main, edition, record);

    await page.reload();
    await expectArticle(page, record);
    // The way back to the map sits in the page's bar, before its search and theme.
    const bar = page.getByRole("banner");
    const mapLink = sourceLink(bar, "Find in current atlas");
    await expect(mapLink).toHaveAttribute("href", `/?focus=${record.accession}`);
    await expect(main.getByRole("heading", { level: 1 })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(sourceLink(main, "Link to this edition")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(bar.getByRole("button", { name: "Dark theme" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(bar.getByRole("combobox", { name: "Find a protein" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(mapLink).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`[?&]focus=${record.accession}$`));
    await expect(page.getByTestId("focused")).toContainText(record.accession);

    await page.goBack();
    await expectArticle(page, record);
    await page.goForward();
    await expect(page.getByTestId("focused")).toContainText(record.accession);
  });

  test("a direct unplaced protein record reads the current edition with WebGL disabled", async ({
    page,
  }) => {
    const edition = readProteinEdition(name);
    const record = recordFrom(edition, unplacedAccession);
    if (record.missing === undefined) throw new Error("the unplaced protein has no missing reason");
    expect(record.gene_symbol).toBeNull();
    const requested: string[] = [];
    page.on("request", (request) => requested.push(new URL(request.url()).pathname));
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      let webglRequests = 0;
      Reflect.set(window, "gcRecordWebGlRequests", webglRequests);
      HTMLCanvasElement.prototype.getContext = function (kind: string, ...options: unknown[]) {
        if (kind === "webgl" || kind === "webgl2" || kind === "experimental-webgl") {
          webglRequests++;
          Reflect.set(window, "gcRecordWebGlRequests", webglRequests);
          return null;
        }
        return Reflect.apply(getContext, this, [kind, ...options]);
      };
    });

    await page.goto(`/p/${record.accession}`);
    const main = await expectArticle(page, record);
    expect(requested).toContain(`/release/${name}/manifest.json`);
    await expect(descriptionValue(main, "Gene symbol")).toHaveText(/not recorded|no gene symbol/i);
    await expect(main).toContainText(record.missing.reason);
    await expect(descriptionValue(main, "x")).toHaveCount(0);
    await expect(descriptionValue(main, "y")).toHaveCount(0);
    await expectComparison(main, record, edition.rows.length);
    await expectEvidence(main, edition, record);
    await expect(sourceLink(main, "Link to this edition")).toHaveAttribute(
      "href",
      pinnedProteinPath(edition, record.accession),
    );
    expect(await page.evaluate(() => Reflect.get(window, "gcRecordWebGlRequests"))).toBe(0);
  });

  test("rejects an absent accession and invalid edition without showing previous evidence", async ({
    page,
  }) => {
    const edition = readProteinEdition(name);
    const record = recordFrom(edition, ordinaryAccession);
    expect(edition.rows.some((row) => row.accession === unknownAccession)).toBe(false);
    // Optional reads from the previous record can start while a new navigation
    // is pending. Track the document that actually initiated each request.
    const network = await page.context().newCDPSession(page);
    await network.send("Network.enable");
    const reads: { document: string; path: string }[] = [];
    network.on("Network.requestWillBeSent", (event) => {
      const path = new URL(event.request.url).pathname;
      if (path.startsWith("/release/")) reads.push({ document: event.documentURL, path });
    });
    await page.goto(pinnedProteinPath(edition, record.accession));
    await expectArticle(page, record);

    // Change the URL in the same document so this also catches stale state
    // that a full navigation would inadvertently clear.
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    await page.evaluate(
      (path) => history.pushState(history.state, "", path),
      `/p/${unknownAccession}`,
    );
    await expectUnavailable(page, record);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
    await expect(page.getByRole("alert")).toContainText(unknownAccession);
    if (edition.manifest.sample) await expect(page.getByRole("alert")).toContainText(/sample/i);
    await page.goto(pinnedProteinPath(edition, record.accession));
    await expectArticle(page, record);

    expect(reads.filter((r) => r.document === page.url()).map((r) => r.path)).toContain(
      `/release/${name}/${edition.proteins.path}`,
    );

    for (const query of [
      `edition=unknown&release=${edition.manifestFile.hash}`,
      `edition=${edition.name}`,
      `release=${edition.manifestFile.hash}`,
    ]) {
      await page.goto(`/p/${record.accession}?${query}`);
      await expectUnavailable(page, record);
      expect(reads.filter((r) => r.document === page.url())).toEqual([]);
    }
  });

  test("does not substitute the current edition for an unknown pin or show damaged data", async ({
    page,
  }) => {
    const edition = readProteinEdition(name);
    const record = recordFrom(edition, ordinaryAccession);
    await page.goto(`/p/${record.accession}?edition=${name}&release=${"0".repeat(64)}`);
    await expectUnavailable(page, record);

    const index = edition.proteins;
    let damagedRequests = 0;
    // A valid, equal-size JSON body rules out size and decode errors as excuses
    // to refuse the response. Only its digest disagrees with the manifest.
    const changed = Buffer.from(
      index.bytes
        .toString("utf8")
        .replace(`"length":${record.length},`, `"length":${record.length + 1},`),
    );
    expect(changed.length).toBe(index.bytes.length);
    expect(digest(changed)).not.toBe(index.hash);
    await page.route(
      (url) => url.pathname === `/release/${name}/${index.path}`,
      (route) => {
        damagedRequests++;
        return route.fulfill({ contentType: "application/json", body: changed });
      },
    );
    await page.goto(pinnedProteinPath(edition, record.accession));
    await expectUnavailable(page, record);
    expect(damagedRequests).toBeGreaterThan(0);
    await expect(sourceLink(page.getByRole("main"), "Protein index")).toHaveCount(0);
  });

  test("uses the altered pinned index for both the reported length and all comparison groups", async ({
    page,
  }) => {
    const edition = readProteinEdition(name);
    const record = recordFrom(edition, ordinaryAccession);
    const modified = alteredLength(edition, record);
    expect(record.comparison["Same length"]).toBeGreaterThan(1);
    expect(record.comparison.Longer).toBeGreaterThan(0);
    const releasePrefix = `/release/${name}/`;
    const requested: string[] = [];
    page.on("request", (request) => requested.push(new URL(request.url()).pathname));
    await page.route(
      (url) => url.pathname.startsWith(releasePrefix),
      (route) => {
        const file = new URL(route.request().url()).pathname.slice(releasePrefix.length);
        const body = modified.files.get(file);
        return body === undefined
          ? route.fallback()
          : route.fulfill({ contentType: "application/json", body });
      },
    );

    await page.goto(modified.url);
    const main = await expectArticle(page, record);
    const comparison = { Shorter: edition.rows.length - 1, "Same length": 1, Longer: 0 };
    await expectComparison(
      main,
      { ...record, length: modified.length, comparison },
      edition.rows.length,
    );
    await expectSource(main, edition.name, "Protein index", modified);
    expect(requested).not.toContain(`${releasePrefix}manifest.json`);
    expect(requested).not.toContain(`${releasePrefix}${edition.proteins.path}`);
  });

  for (const [size, width, height] of [
    ["desktop", 1440, 900],
    ["phone", 375, 812],
  ] as const) {
    for (const colorScheme of ["light", "dark"] as const) {
      test.describe(`${size} in ${colorScheme}`, () => {
        test.use({ viewport: { width, height }, colorScheme, reducedMotion: "reduce" });

        test("fits the record and provides accessible source links", async ({ page }) => {
          const edition = readProteinEdition(name);
          const record = recordFrom(edition, ordinaryAccession);
          await page.goto(pinnedProteinPath(edition, record.accession));
          const main = await expectArticle(page, record);
          await focusByTab(page, sourceLink(main, "Protein index"));
          expect(await axeViolations(page)).toEqual([]);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
        });
      });
    }
  }
}
