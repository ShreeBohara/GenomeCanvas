import { createHash } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { axeViolations, cameraOf, openAtlas } from "./helpers.js";
import { cameraMoment, momentsDuring } from "./move-frames.js";
import { expectPhoneMapFit } from "./phone-map-fit.js";
import { readBuiltFile, readBuiltRelease } from "./release.js";

const manifestBytes = readBuiltFile("manifest.json");
const digest = createHash("sha256").update(manifestBytes).digest("hex");
const manifest = JSON.parse(manifestBytes.toString("utf8")) as {
  release: string;
  row_count: number;
  files: Record<"points" | "proteins" | "unplaced", { path: string }>;
  sources: { uniprot: { name: string; version: string } };
};
const proteins = JSON.parse(readBuiltFile(manifest.files.proteins.path).toString("utf8")) as {
  rows: { accession: string; gene_symbol: string; length: number; name: string }[];
};
const unplaced = JSON.parse(readBuiltFile(manifest.files.unplaced.path).toString("utf8")) as {
  rows: { accession: string; row: number; reason: string }[];
};
const points = readBuiltFile(manifest.files.points.path);
const assetRoot = `/release/${manifest.release}/`;
const atlas = "Human proteome";
const entry = "Follow p53 and titin";
const p53Title = "Why p53 has a position";
const titinTitle = "Why titin has no position";
const readable = new Intl.NumberFormat("en");

function proteinOf(accession: string) {
  const row = proteins.rows.findIndex((protein) => protein.accession === accession);
  const protein = proteins.rows[row];
  if (!protein) throw new Error(`The release has no ${accession} record`);
  // points/1 stores all x coordinates, then all y coordinates, after the header.
  const x = points.readFloatLE(16 + 4 * row);
  const y = points.readFloatLE(16 + 4 * (manifest.row_count + row));
  return { ...protein, row, x, y };
}

const p53 = proteinOf("P04637");
const titin = proteinOf("Q8WZ42");
const titinGap = unplaced.rows.find((item) => item.accession === titin.accession);
if (!titinGap) throw new Error(`The release has no gap record for ${titin.accession}`);

function stepPath(step: "p53" | "titin") {
  return `/?${new URLSearchParams({ trail: "p53-titin", step, release: digest })}`;
}

function trailOf(page: Page) {
  return page.getByRole("region", { name: "p53 and titin walkthrough" });
}

async function expectStep(page: Page, step: "p53" | "titin") {
  const trail = trailOf(page);
  await expect(
    trail.getByRole("heading", { name: step === "p53" ? p53Title : titinTitle }),
  ).toBeVisible();
  const { searchParams } = new URL(page.url());
  expect(searchParams.getAll("trail")).toEqual(["p53-titin"]);
  expect(searchParams.getAll("step")).toEqual([step]);
  expect(searchParams.getAll("release")).toEqual([digest]);
}

async function expectSources(page: Page, protein: typeof p53) {
  const trail = trailOf(page);
  const p53Step = protein.accession === p53.accession;
  const record = p53Step ? "Map positions" : "Unplaced proteins";
  const path = manifest.files[p53Step ? "points" : "unplaced"].path;
  await expect(trail.getByRole("link", { name: `UniProt ${protein.accession}` })).toHaveAttribute(
    "href",
    `https://www.uniprot.org/uniprotkb/${protein.accession}/entry`,
  );
  await expect(trail).toContainText(manifest.sources.uniprot.name);
  await expect(trail).toContainText(manifest.sources.uniprot.version);
  await expect(trail).toContainText(`zero-based row ${readable.format(protein.row)}.`);
  if (p53Step)
    await expect(trail).toContainText(`x ${protein.x.toFixed(3)}, y ${protein.y.toFixed(3)}`);
  const url = (path: string) => new URL(`${assetRoot}${path}`, page.url()).href;
  await expect(trail.getByRole("link", { name: "Protein index" })).toHaveAttribute(
    "href",
    url(manifest.files.proteins.path),
  );
  await expect(trail.getByRole("link", { name: record })).toHaveAttribute("href", url(path));
  await expect(trail.getByRole("link", { name: "Release manifest" })).toHaveAttribute(
    "href",
    url(`manifest.${digest}.json`),
  );
}

test("follows release evidence, restores an exact step across contexts and navigates back to the map", async ({
  browser,
  page,
}) => {
  expect([p53.x, p53.y].every(Number.isFinite)).toBe(true);
  expect([titin.x, titin.y].every(Number.isNaN)).toBe(true);
  expect(unplaced.rows.some(({ accession }) => accession === p53.accession)).toBe(false);
  expect(titinGap.row).toBe(titin.row);

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => sessionStorage.setItem("copiedLink", text),
      },
    });
  });

  await openAtlas(page);
  await page.getByRole("link", { name: entry }).click();
  await expectStep(page, "p53");
  const trail = trailOf(page);
  await expect(trail.getByRole("button", { name: "Previous" })).toBeDisabled();
  await expect(trail).toContainText(`${readable.format(p53.length)} amino acids`);
  await expect(trail).toContainText(/predicted/i);
  await expect(page.getByTestId("focus-pin")).toHaveText(p53.gene_symbol);
  await trail.getByText("Evidence and sources", { exact: true }).click();
  await expectSources(page, p53);

  await trail.getByRole("button", { name: "Next" }).click();
  await expectStep(page, "titin");
  await expect(trail.getByRole("button", { name: "Next" })).toBeDisabled();
  await expect(trail).toContainText(`${readable.format(titin.length)} amino acids`);
  await expect(trail).toContainText(titinGap.reason);
  await expect(page.getByTestId("focus-pin")).toBeHidden();

  const url = new URL(page.url());
  const href = await trail.getByRole("link", { name: "Open step link" }).getAttribute("href");
  expect(new URL(href ?? "", url.origin).href).toBe(url.href);
  await trail.getByRole("button", { name: "Copy step link" }).click();
  await expect(trail.getByRole("status")).toHaveText("Step link copied.");
  expect(await page.evaluate(() => sessionStorage.getItem("copiedLink"))).toBe(url.href);
  const second = await browser.newContext();
  try {
    const reader = await second.newPage();
    await reader.goto(url.href);
    await expectStep(reader, "titin");
    await expect(trailOf(reader)).toContainText(titinGap.reason);
    await trailOf(reader).getByText("Evidence and sources", { exact: true }).click();
    await expectSources(reader, titin);
    await reader.reload();
    await expectStep(reader, "titin");
  } finally {
    await second.close();
  }

  await page.goBack();
  await expectStep(page, "p53");
  await page.goForward();
  await expectStep(page, "titin");
  await trail.getByRole("button", { name: "Previous" }).click();
  await expectStep(page, "p53");
  await trail.getByRole("button", { name: "Return to atlas" }).click();
  await expect(page.getByRole("heading", { name: atlas })).toBeVisible();
  await expect(trail).toHaveCount(0);
  expect(new URL(page.url()).search).toBe("");
  await page.goBack();
  await expectStep(page, "p53");

  const search = page.getByRole("combobox", { name: "Find a protein" });
  await search.fill(p53.accession);
  await search.press("Enter");
  await expect(trail).toHaveCount(0);
  expect(new URL(page.url()).search).toBe(`?focus=${p53.accession}`);
  await expect(page.getByTestId("focused").getByRole("heading", { level: 2 })).toHaveText(
    p53.gene_symbol,
  );
  await page.goBack();
  await expectStep(page, "p53");
});

test("reads the explanation and sources without WebGL and with clipboard access unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...options: unknown[]
    ) {
      if (kind === "webgl2" || kind === "webgl" || kind === "experimental-webgl") return null;
      return Reflect.apply(original, this, [kind, ...options]);
    } as typeof original;
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto(stepPath("p53"));
  await expectStep(page, "p53");
  expect(
    await page.evaluate(() => document.createElement("canvas").getContext("webgl2") === null),
  ).toBe(true);
  const trail = trailOf(page);
  await expect(trail).toContainText(`${readable.format(p53.length)} amino acids`);
  await trail.getByRole("button", { name: "Next" }).click();
  await expectStep(page, "titin");
  await expect(trail).toContainText(titinGap.reason);
  await trail.getByText("Evidence and sources", { exact: true }).click();
  await expectSources(page, titin);
  await trail.getByRole("button", { name: "Copy step link" }).click();
  const link = trail.getByRole("link", { name: "Open step link" });
  await expect(trail.getByRole("status")).toContainText("Use Open step link");
  await expect(link).toBeFocused();
  const href = await link.getAttribute("href");
  expect(new URL(href ?? "", page.url()).search).toBe(new URL(page.url()).search);
  await expect(page.getByRole("combobox", { name: "Find a protein" })).toBeEnabled();
  const [opened] = await Promise.all([page.waitForEvent("popup"), link.click()]);
  await expectStep(opened, "titin");
  await opened.close();
});

for (const [label, path] of [
  ["missing release", "/?trail=p53-titin&step=p53"],
  ["wrong release", stepPath("p53").replace(digest, "0".repeat(64))],
  ["malformed release", stepPath("p53").replace(digest, "short")],
  ["unknown trail", stepPath("p53").replace("p53-titin", "unknown")],
  ["unknown step", stepPath("p53").replace("step=p53", "step=unknown")],
  ["ambiguous trail", `${stepPath("p53")}&trail=p53-titin`],
  ["ambiguous step", `${stepPath("p53")}&step=titin`],
  ["ambiguous release", `${stepPath("p53")}&release=${digest}`],
  ["conflicting protein", `${stepPath("p53")}&focus=${titin.accession}`],
  ["ambiguous protein", `${stepPath("p53")}&focus=${p53.accession}&focus=${p53.accession}`],
]) {
  test(`refuses a link with ${label} and recovers the ordinary atlas`, async ({ page }) => {
    await openAtlas(page, path);
    const warning = page.getByRole("alert").filter({ hasText: /walkthrough/i });
    await expect(warning).toBeVisible();
    await expect(page.getByRole("heading", { name: p53Title })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: titinTitle })).toHaveCount(0);
    await expect(page.getByTestId("focus-pin")).toBeHidden();
    await page.getByRole("button", { name: "Return to atlas" }).click();
    await expect(warning).toHaveCount(0);
    await expect(page.getByRole("heading", { name: atlas })).toBeVisible();
    const search = page.getByRole("combobox", { name: "Find a protein" });
    await expect(search).toBeEnabled();
    await search.fill(titin.accession);
    await search.press("Enter");
    await expect(page).toHaveURL(new RegExp(`\\?focus=${titin.accession}$`));
    await expect(page.getByTestId("not-on-map")).toContainText(titinGap.reason);
  });
}

test("accepts a matching focus on a pinned step", async ({ page }) => {
  await openAtlas(page, `${stepPath("p53")}&focus=${p53.accession}`);
  await expectStep(page, "p53");
  await expect(page.getByTestId("focus-pin")).toHaveText(p53.gene_symbol);
});

test("binds the step to the response bytes while a byte-different release can still be browsed", async ({
  page,
}) => {
  await page.route(`**${assetRoot}manifest*.json`, async (route) => {
    const response = await route.fetch();
    const body = Buffer.concat([await response.body(), Buffer.from("\n")]);
    await route.fulfill({ response, body });
  });
  await page.goto(stepPath("p53"));
  await expect(
    page.getByRole("heading", { name: "This atlas edition could not be verified" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: p53Title })).toHaveCount(0);
  await page.getByRole("button", { name: "Return to atlas" }).click();
  await expect(page.getByRole("link", { name: entry })).toHaveCount(0);
  const search = page.getByRole("combobox", { name: "Find a protein" });
  await expect(search).toBeEnabled();
  await search.fill(p53.accession);
  await search.press("Enter");
  await expect(page).toHaveURL(new RegExp(`\\?focus=${p53.accession}$`));
  await expect(page.getByTestId("focus-pin")).toHaveText(p53.gene_symbol);
});

test("waits for the release record before showing a claim or focusing the map", async ({
  page,
}) => {
  let sendRecord = () => {};
  const held = new Promise<void>((resolve) => {
    sendRecord = resolve;
  });
  await page.route(`**${assetRoot}${manifest.files.unplaced.path}`, async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto(stepPath("p53"));
    await expect(page.getByText("Reading the walkthrough evidence…")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Find a protein" })).toBeDisabled();
    await expect(page.getByRole("heading", { name: p53Title })).toHaveCount(0);
    await expect(
      page.getByText(`${readable.format(p53.length)} amino acids`, { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByTestId("focus-pin")).toBeHidden();
  } finally {
    sendRecord();
  }
  await expectStep(page, "p53");
  await expect(page.getByTestId("focus-pin")).toHaveText(p53.gene_symbol);
});

test("explains a missing evidence file and recovers after the file becomes available", async ({
  page,
}) => {
  let available = false;
  await page.route(`**${assetRoot}${manifest.files.unplaced.path}`, async (route) => {
    if (available) await route.continue();
    else await route.abort("failed");
  });
  await openAtlas(page, stepPath("titin"));
  await expect(
    page.getByRole("alert").filter({ hasText: /evidence for this walkthrough/i }),
  ).toBeVisible();
  await expect(trailOf(page)).toHaveCount(0);
  await expect(page.getByText(titinGap.reason, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Return to atlas" }).click();
  await expect(page.getByRole("heading", { name: atlas })).toBeVisible();
  await expect(page.getByTestId("details-unavailable")).toBeVisible();
  available = true;
  await page.getByRole("button", { name: "Retry evidence" }).click();
  await expect(page.getByRole("combobox", { name: "Find a protein" })).toBeEnabled();
  await page.getByRole("link", { name: entry }).click();
  await expectStep(page, "p53");
});

test.describe("phone with dark theme and reduced motion", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: "dark", reducedMotion: "reduce" });

  test("shows the same overview on a direct titin link and after p53", async ({ page }) => {
    const canvas = await openAtlas(page, stepPath("titin"));
    await expectStep(page, "titin");
    await expectPhoneMapFit(page, canvas, readBuiltRelease());
    const overview = await cameraOf(canvas);
    const trail = trailOf(page);
    await trail.getByRole("button", { name: "Previous" }).click();
    await expectStep(page, "p53");
    await expect.poll(() => cameraOf(canvas)).not.toEqual(overview);
    await trail.getByRole("button", { name: "Next" }).click();
    await expectStep(page, "titin");
    await expect.poll(() => cameraOf(canvas)).toEqual(overview);
    await expect(page.getByTestId("focus-pin")).toBeHidden();
  });

  test("keeps the sample map and step navigation usable on a shorter phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const canvas = await openAtlas(page, stepPath("titin"));
    await expectStep(page, "titin");
    await expectPhoneMapFit(page, canvas, readBuiltRelease());
    const trail = trailOf(page);
    const previous = trail.getByRole("button", { name: "Previous" });
    await expect(previous).toBeInViewport({ ratio: 1 });
    await expect(trail.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
    const expectTitleAboveNavigation = async () => {
      const heading = await trail.getByRole("heading", { name: titinTitle }).boundingBox();
      const navigation = await previous.locator("..").boundingBox();
      if (!heading || !navigation)
        throw new Error("The step heading and navigation must be visible");
      expect(heading.y + heading.height).toBeLessThanOrEqual(navigation.y);
    };
    await expectTitleAboveNavigation();
    // Check width and height separately because the platform fonts can change either one.
    const typography = await page.addStyleTag({
      content: ".trail-question { line-height: 1.5; }",
    });
    await expectTitleAboveNavigation();
    await typography.evaluate((style) => {
      style.textContent = ":root { --gc-font-sans: Verdana, sans-serif; }";
    });
    await expectTitleAboveNavigation();

    const overview = await cameraOf(canvas);
    const map = page.getByRole("application", { name: /^Map of/ });
    // The zoom buttons give their room to the map here; fingers and keys zoom it.
    await map.press("+");
    await expect.poll(() => cameraOf(canvas)).not.toEqual(overview);
    await map.press("0");
    await expect.poll(() => cameraOf(canvas)).toEqual(overview);
    await map.press("+");
    await expect.poll(() => cameraOf(canvas)).not.toEqual(overview);
    await page.getByRole("button", { name: "Show every protein" }).click();
    await expect.poll(() => cameraOf(canvas)).toEqual(overview);
  });

  test("reads and navigates steps by keyboard with an immediate map focus", async ({ page }) => {
    await page.clock.install();
    const canvas = await openAtlas(page);
    const start = page.getByRole("link", { name: entry });
    await expect(start).toBeInViewport();
    expect((await canvas.boundingBox())?.height).toBeGreaterThan(812 / 2);
    const pin = page.getByTestId("focus-pin");
    const cameras = await momentsDuring(
      page,
      cameraMoment(canvas),
      async () => {
        await start.focus();
        await page.keyboard.press("Enter");
      },
      async () => (await pin.count()) > 0 && (await pin.textContent()) === p53.gene_symbol,
    );
    await expectStep(page, "p53");
    // The map may first make room for the sheet, at the same zoom. A flight to
    // p53 would draw the zooms in between.
    expect(new Set(cameras.map((camera) => camera[2])).size).toBe(2);
    await expect(pin).toHaveText(p53.gene_symbol);
    await expect(pin).toBeInViewport({ ratio: 0.9 });
    const trail = trailOf(page);
    const next = trail.getByRole("button", { name: "Next" });
    const previous = trail.getByRole("button", { name: "Previous" });
    await expect(next).toBeInViewport({ ratio: 1 });
    await expect(previous).toBeInViewport({ ratio: 1 });
    await expect(trail.getByRole("heading", { name: p53Title })).toBeInViewport();
    await expect(trail.getByRole("heading", { name: p53Title })).toBeFocused();
    const evidence = trail.getByText("Evidence and sources", { exact: true });
    await page.keyboard.press("Tab");
    await expect(evidence).toBeFocused();
    await page.keyboard.press("Enter");
    await expectSources(page, p53);
    await next.focus();
    await page.keyboard.press("Enter");
    await expectStep(page, "titin");
    await expect(next).toBeInViewport({ ratio: 1 });
    await expect(previous).toBeInViewport({ ratio: 1 });
    await expect(trail.getByRole("heading", { name: titinTitle })).toBeInViewport();
    await expect(trail.getByRole("heading", { name: titinTitle })).toBeFocused();
    await trail.getByText("Evidence and sources", { exact: true }).focus();
    await page.keyboard.press("Enter");
    await expectSources(page, titin);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
    expect(await axeViolations(page)).toEqual([]);
    await previous.focus();
    await page.keyboard.press("Enter");
    await expectStep(page, "p53");
    await expect(trail.getByRole("heading", { name: p53Title })).toBeFocused();
    const exit = trail.getByRole("button", { name: "Return to atlas" });
    await exit.focus();
    await page.keyboard.press("Enter");
    await expect(start).toBeInViewport();
    await expect(start).toBeFocused();
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`passes a ${colorScheme}-theme desktop accessibility audit with step evidence open`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openAtlas(page, stepPath("titin"));
    await expectStep(page, "titin");
    await trailOf(page).getByText("Evidence and sources", { exact: true }).click();
    await expectSources(page, titin);
    expect(await axeViolations(page)).toEqual([]);
  });
}
