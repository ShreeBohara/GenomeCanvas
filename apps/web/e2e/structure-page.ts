import { expect, type Page, test } from "@playwright/test";
import { digest, type EditionName } from "./protein-page-release.js";
import { readBuiltFile, readBuiltRelease } from "./release.js";

interface Piece {
  fragment: number;
  start: number;
  end: number;
  offset: number;
  bytes: number;
  mean_plddt: number;
  confidence_counts: number[];
  secondary_counts: number[];
  sequence_note: string;
}
interface Row {
  accession: string;
  status: string;
  reason: string | null;
  models: Piece[];
}

function modelEvidence(edition: EditionName, accession: string) {
  const release = readBuiltRelease(edition);
  const row = release.proteins.findIndex((p) => p.accession === accession);
  const file = release.manifest.files[`structure-${Math.floor(row / 256)}`];
  const pack = release.manifest.files.backbones;
  if (!file || !pack) throw new Error("The built release must contain model evidence");
  const block = JSON.parse(readBuiltFile(file.path, edition).toString()) as {
    first_row: number;
    rows: Row[];
  };
  const record = block.rows[row - block.first_row];
  if (record?.accession !== accession) throw new Error("Inconsistent test accession");
  return { record, block, index: file.path, pack: pack.path };
}
function pieceAt(row: Row, i: number) {
  const piece = row.models[i];
  if (!piece) throw new Error("Missing model in test edition");
  return piece;
}

const drawn = (page: Page) =>
  page.locator(".bb-plate canvas").evaluate((element: HTMLCanvasElement) => element.toDataURL());
const range = (piece: Piece) => `bytes=${piece.offset}-${piece.offset + piece.bytes - 1}`;
const accession = "P04637";

export function exerciseStructures(edition: EditionName) {
  test("the protein record paints before its model; exact coordinates drive a rotatable, resettable drawing", async ({
    page,
  }) => {
    const { index, pack, record } = modelEvidence(edition, accession);
    const model = pieceAt(record, 0);
    let releaseIndex = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseIndex = resolve;
    });
    const requests: (string | null)[] = [];
    page.on("request", (req) => {
      if (new URL(req.url()).pathname.endsWith(pack)) requests.push(req.headers().range ?? null);
    });
    const indexResponse = page.waitForRequest((req) => new URL(req.url()).pathname.endsWith(index));
    await page.route(
      (url) => url.pathname.endsWith(index),
      async (route) => {
        await gate;
        await route.continue();
      },
    );
    await page.goto(`/p/${accession}`);
    await indexResponse;
    try {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: "Protein index", exact: true })).toBeVisible();
      expect(requests).toEqual([]);
    } finally {
      releaseIndex();
    }
    const region = page.getByRole("region", { name: "Predicted structure" });
    await expect(region.getByText(model.mean_plddt.toFixed(1), { exact: true })).toBeVisible();
    await expect(region).toContainText(model.sequence_note);
    await expect(region.getByRole("link")).toHaveAttribute(
      "href",
      `https://alphafold.ebi.ac.uk/entry/${accession}`,
    );
    expect(requests).toEqual([range(model)]);
    const plate = page.getByRole("application", { name: "Rotate predicted backbone" });
    await plate.focus();
    const original = await drawn(page);
    await plate.press("ArrowRight");
    await expect.poll(() => drawn(page)).not.toBe(original);
    await plate.press("Home");
    await expect.poll(() => drawn(page)).toBe(original);
    await region.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => drawn(page)).not.toBe(original);
    await region.getByRole("button", { name: "Reset" }).click();
    await expect.poll(() => drawn(page)).toBe(original);
    const box = await plate.boundingBox();
    if (!box) throw new Error("The model has no drawing area");
    const cx = box.x + box.width / 2,
      cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 46, cy + 21, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => drawn(page)).not.toBe(original);
    expect(requests).toHaveLength(1);
  });

  test("titin reads each selected fragment as its own byte range with its own confidence and sequence interval", async ({
    page,
  }) => {
    const { record, pack } = modelEvidence(edition, "Q8WZ42");
    const second = pieceAt(record, 1);
    const ranges: (string | undefined)[] = [];
    page.on("request", (req) => {
      if (new URL(req.url()).pathname.endsWith(pack)) ranges.push(req.headers().range);
    });
    await page.goto("/p/Q8WZ42");
    const region = page.getByRole("region", { name: "Predicted structure" });
    const select = region.getByRole("combobox", { name: "Model fragment" });
    await expect(select.locator("option")).toHaveCount(record.models.length);
    await expect(region.getByRole("img")).toBeVisible();
    await select.focus();
    await select.selectOption(String(second.fragment));
    await expect(region.getByText(second.mean_plddt.toFixed(1), { exact: true })).toBeVisible();
    await expect(region.getByRole("img")).toHaveAccessibleName(
      new RegExp(
        `Residues ${second.start.toLocaleString("en-US")}–${second.end.toLocaleString("en-US")}`,
      ),
    );
    await expect(region.getByRole("link")).toHaveAttribute(
      "href",
      "https://alphafold.ebi.ac.uk/download",
    );
    expect(ranges).toEqual([range(pieceAt(record, 0)), range(second)]);
  });

  test.describe("on a phone with reduced motion", () => {
    test.use({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    test("touch rotation changes the projected molecule and tapping reset restores it", async ({
      page,
    }) => {
      await page.goto(`/p/${accession}`);
      const plate = page.getByRole("application", { name: "Rotate predicted backbone" });
      await expect(plate).toBeVisible();
      const reset = page.getByRole("button", { name: "Reset", exact: true });
      // Keep both touch targets visible without a page scroll during the gesture.
      await page.locator(".bb-plate").scrollIntoViewIfNeeded();
      await expect(reset).toBeInViewport({ ratio: 1 });
      const before = await drawn(page);
      const box = await plate.boundingBox();
      if (!box) throw new Error("The backbone has no touch surface");
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const session = await page.context().newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + 40, y: y + 10 }],
      });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(() => drawn(page)).not.toBe(before);
      await reset.tap();
      await expect.poll(() => drawn(page)).toBe(before);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        375,
      );
    });
    test("a native zoom tap activates once and a drag off the button leaves the model alone", async ({
      page,
    }) => {
      await page.goto(`/p/${accession}`);
      const orbit = page.getByRole("application", { name: "Rotate predicted backbone" });
      const zoom = page.getByRole("button", { name: "Zoom in", exact: true });
      await orbit.waitFor();
      await page.locator(".bb-plate").scrollIntoViewIfNeeded();
      await expect(zoom).toBeInViewport({ ratio: 1 });
      const original = await drawn(page);
      await orbit.press("=");
      await expect.poll(() => drawn(page)).not.toBe(original);
      const once = await drawn(page);
      await orbit.press("Home");
      await expect.poll(() => drawn(page)).toBe(original);
      await zoom.tap();
      await expect.poll(() => drawn(page)).toBe(once);
      const box = await zoom.boundingBox();
      if (!box) throw new Error("Zoom control is unavailable");
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const session = await page.context().newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - 65 }],
      });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      // Keyboard zoom-out returns to the original only if the sweep never activated Zoom in.
      await orbit.press("-");
      await expect.poll(() => drawn(page)).toBe(original);
    });
  });

  test("navigating away aborts an unfinished coordinate read", async ({ page }) => {
    const { pack } = modelEvidence(edition, accession);
    await page.addInitScript((pack) => {
      const original = window.fetch;
      window.fetch = (input, init) => {
        if (String(input).includes(pack) && !document.documentElement.dataset.pendingBackbone) {
          document.documentElement.dataset.pendingBackbone = "yes";
          return new Promise((_resolve, reject) =>
            init?.signal?.addEventListener(
              "abort",
              () => {
                document.documentElement.dataset.abortedBackbone = "yes";
                reject(new DOMException("Navigated to another protein", "AbortError"));
              },
              { once: true },
            ),
          );
        }
        return original(input, init);
      };
    }, pack);
    await page.goto(`/p/${accession}`);
    await expect(page.locator("html")).toHaveAttribute("data-pending-backbone", "yes");
    await page.evaluate(() => history.pushState(history.state, "", "/p/Q8WZ42"));
    await expect(page.locator("html")).toHaveAttribute("data-aborted-backbone", "yes");
    await expect(page.getByRole("combobox", { name: "Model fragment" })).toBeVisible();
    await expect(page.getByRole("img", { name: /Predicted alpha-carbon trace/ })).toBeVisible();
  });

  test("a graphic-free record retains residue counts and the model sequence comparison", async ({
    page,
  }) => {
    const { record } = modelEvidence(edition, accession);
    const model = pieceAt(record, 0);
    await page.addInitScript(() =>
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null }),
    );
    await page.goto(`/p/${accession}`);
    const region = page.getByRole("region", { name: "Predicted structure" });
    await expect(region).toContainText("The drawing is unavailable");
    await expect(region.locator(".bb-legend dd")).toHaveText(
      model.confidence_counts.map((n) => n.toLocaleString("en-US")),
    );
    await expect(region.locator(".bb-secondary dd")).toHaveText(
      model.secondary_counts.map((n) => n.toLocaleString("en-US")),
    );
    await expect(region).toContainText(model.sequence_note);
  });

  test("an ignored range or missing model leaves the protein evidence available", async ({
    page,
  }) => {
    const { pack } = modelEvidence(edition, accession);
    const requests: string[] = [];
    await page.route(
      (url) => url.pathname.endsWith(pack),
      (route) => {
        requests.push(route.request().headers().range ?? "");
        return route.fulfill({ status: 200, body: "This origin ignored the requested range." });
      },
    );
    await page.goto(`/p/${accession}`);
    await expect(page.getByText(/coordinates for residues .* could not be verified/)).toBeVisible();
    expect(requests).toHaveLength(1);
    const missing = modelEvidence(edition, "A0A0A0MT78").record;
    if (!missing.reason) throw new Error("The absent test protein should carry a source reason");
    await page.goto(`/p/${missing.accession}`);
    await expect(page.getByText(missing.reason, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Protein index", exact: true })).toBeVisible();
    await expect(page.locator(".bb-plate canvas")).toHaveCount(0);
    expect(requests).toHaveLength(1);
  });

  test("a changed source sequence keeps its original residue window and its explicit qualification", async ({
    page,
  }) => {
    const { record, block, index } = modelEvidence(edition, accession);
    const original = pieceAt(record, 0);
    const note = "The model uses an older sequence than the UniProt sequence in this edition.";
    const changedBlock = Buffer.from(
      JSON.stringify({
        ...block,
        rows: block.rows.map((row) =>
          row.accession === accession
            ? { ...row, models: [{ ...original, sequence_match: false, sequence_note: note }] }
            : row,
        ),
      }),
    );
    const hash = digest(changedBlock);
    const path = index.replace(/\.[0-9a-f]{16}\.json$/, `.${hash.slice(0, 16)}.json`);
    const manifest = JSON.parse(readBuiltFile("manifest.json", edition).toString());
    const key = `structure-${Math.floor(block.first_row / 256)}`;
    manifest.files[key] = {
      ...manifest.files[key],
      path,
      sha256: hash,
      bytes: changedBlock.length,
    };
    const manifestBytes = Buffer.from(JSON.stringify(manifest));
    const pin = digest(manifestBytes);
    await page.route(
      (url) => url.pathname.endsWith(`manifest.${pin}.json`),
      (route) => route.fulfill({ body: manifestBytes, contentType: "application/json" }),
    );
    await page.route(
      (url) => url.pathname.endsWith(path),
      (route) => route.fulfill({ body: changedBlock, contentType: "application/json" }),
    );
    await page.goto(`/p/${accession}?edition=${edition}&release=${pin}`);
    await expect(page.getByText(note, { exact: true })).toBeVisible();
    await page.getByText("Locate a curated sequence feature", { exact: true }).click();
    await expect(page.getByText(/Its residue numbers cannot be matched/)).toBeVisible();
    await expect(page.getByLabel(/^Feature within residues/)).toHaveCount(0);
    await page.getByText(/^Sequence features \(/).click();
    await page.getByText(/^DNA-binding region \(/).click();
    await expect(page.getByRole("button", { name: /Show on predicted structure/ })).toHaveCount(0);
    await expect(page.getByRole("img", { name: /Predicted alpha-carbon trace/ })).toBeVisible();
  });

  test("a pinned edition predating structures keeps its readable protein page", async ({
    page,
  }) => {
    const manifest = JSON.parse(readBuiltFile("manifest.json", edition).toString());
    delete manifest.sources["alphafold-db"];
    for (const key of Object.keys(manifest.files))
      if (key === "backbones" || key.startsWith("structure-")) delete manifest.files[key];
    const bytes = Buffer.from(JSON.stringify(manifest));
    const sha = digest(bytes);
    await page.route(
      (url) => url.pathname.endsWith(`manifest.${sha}.json`),
      (route) => route.fulfill({ contentType: "application/json", body: bytes }),
    );
    const requested: string[] = [];
    page.on("request", (req) => requested.push(new URL(req.url()).pathname));
    await page.goto(`/p/${accession}?edition=${edition}&release=${sha}`);
    await expect(page.getByText(/edition predates the structure data/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Protein index", exact: true })).toBeVisible();
    expect(requested.filter((url) => /\/(?:structure-\d+\.|backbones\.)/.test(url))).toEqual([]);
  });
}
