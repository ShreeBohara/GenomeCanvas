import { closeSync, openSync, readSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { digest, type EditionName } from "./protein-page-release.js";
import { readBuiltFile, readBuiltRelease, releaseFolder } from "./release.js";

interface Row {
  entry_version: number;
  comments: { type: string; text: string; evidence: { code: string; source: string | null }[] }[];
  subcellular_locations: { locations: string[] }[];
  diseases: { name?: string; description?: string }[];
  features: {
    type: string;
    ordinal: number;
    begin?: number;
    end?: number;
    begin_status: string;
    end_status: string;
    location_sequence?: string;
  }[];
  keywords: { keyword: string }[];
}
function record(edition: EditionName, accession: string) {
  const release = readBuiltRelease(edition);
  const i = release.proteins.findIndex((p) => p.accession === accession);
  const directory = release.manifest.files.curated;
  if (!directory || i < 0) throw Error("Missing curated test protein");
  const info = JSON.parse(readBuiltFile(directory.path, edition).toString());
  const [id, start, length, hash] = info.blocks[Math.floor(i / 256)] as [
    number,
    number,
    number,
    string,
  ];
  const pack = release.manifest.files[`annotations-${id}`];
  if (!pack) throw Error("Missing pack");
  const fd = openSync(new URL(pack.path, releaseFolder(edition)), "r");
  try {
    const read = (n: number, at: number) => {
      const buf = Buffer.alloc(n);
      expect(readSync(fd, buf, 0, n, at)).toBe(n);
      return buf;
    };
    const header = read(length, start);
    expect(digest(header)).toBe(hash);
    const index = JSON.parse(header.toString());
    const [a, pos, size, recordHash] = index.rows[i - index.first_row] as [
      string,
      number,
      number,
      string,
    ];
    expect(a).toBe(accession);
    const offset = start + length + pos;
    const bytes = read(size, offset);
    expect(digest(bytes)).toBe(recordHash);
    return {
      row: JSON.parse(gunzipSync(bytes).toString()) as Row,
      directory: directory.path,
      pack: pack.path,
      offset,
      size,
    };
  } finally {
    closeSync(fd);
  }
}
const p53 = "P04637";

export function exerciseAnnotations(edition: EditionName) {
  const examples: [string, string, number][] = [
    ["A0A075B6H7", "disulfide bond", 2],
    edition === "atlas-sample" ? ["O60716", "cross-link", 1] : ["P01023", "cross-link", 2],
  ];
  for (const [accession, type, sites] of examples) {
    test(`the feature list marks only the annotated ${type} residues for ${accession}`, async ({
      page,
    }) => {
      const { row } = record(edition, accession);
      const feature = row.features.find(
        (f) =>
          f.type === type &&
          f.begin !== undefined &&
          f.end !== undefined &&
          f.begin_status === "certain" &&
          f.end_status === "certain" &&
          !f.location_sequence &&
          (sites === 2 ? f.begin !== f.end : f.begin === f.end),
      );
      if (!feature) throw Error("Expected a source-annotated bond for this protein");
      // Count the actual paths sent to the canvas. Two arc calls inside one
      // stroked path would silently draw a connector, so count separate strokes too.
      await page.addInitScript(() => {
        const ctx = CanvasRenderingContext2D.prototype;
        const originalArc = ctx.arc,
          originalLine = ctx.lineTo,
          originalStroke = ctx.stroke,
          originalImage = ctx.putImageData;
        ctx.putImageData = function (...args: unknown[]) {
          this.canvas.dataset.marks = "";
          return Reflect.apply(originalImage, this, args);
        };
        ctx.arc = function (...args) {
          if (this.strokeStyle === "#d63295") this.canvas.dataset.marks += "ring ";
          return originalArc.apply(this, args);
        };
        ctx.lineTo = function (...args) {
          if (this.strokeStyle === "#d63295") this.canvas.dataset.marks += "line ";
          return originalLine.apply(this, args);
        };
        ctx.stroke = function (...args: unknown[]) {
          if (this.strokeStyle === "#d63295") this.canvas.dataset.marks += "stroke ";
          return Reflect.apply(originalStroke, this, args);
        };
      });
      await page.goto(`/p/${accession}`);
      await page.getByText(/^Sequence features \(/).click();
      const annotations = page.getByRole("region", { name: "Function and annotations" });
      await annotations
        .locator("summary")
        .filter({ hasText: new RegExp(`^${type} \\(`) })
        .click();
      const label = sites === 2 ? `${feature.begin} and ${feature.end}` : String(feature.begin);
      const item = annotations
        .locator(".an-list > li")
        .filter({ has: page.getByText(label, { exact: true }) })
        .first();
      await item.getByRole("button", { name: "Show on predicted structure" }).click();
      await expect(page.getByRole("heading", { name: "Predicted structure" })).toBeFocused();
      await expect(page.getByRole("status").filter({ hasText: "Marked in magenta" })).toContainText(
        label,
      );
      await expect(page.locator(".bb-plate canvas")).toHaveAttribute(
        "data-marks",
        "ring stroke ".repeat(sites),
      );
    });
  }

  test("the verified protein renders before its independent UniProt range and offers its source wording and references", async ({
    page,
  }) => {
    const { row, directory, pack, offset, size } = record(edition, p53);
    const fn = row.comments.find((c) => c.type === "function");
    const location = row.subcellular_locations[0]?.locations[0],
      disease = row.diseases.find((d) => d.name),
      keyword = row.keywords[0],
      feature = row.features.find((f) => f.type === "DNA-binding region");
    if (!fn || !location || !disease?.name || !keyword || !feature || !fn.evidence[0])
      throw Error("Test protein is missing its biological examples");
    let resume = () => {};
    const delay = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const ranges: string[] = [];
    page.on("request", (req) => {
      if (new URL(req.url()).pathname.endsWith(pack)) ranges.push(req.headers().range ?? "");
    });
    await page.route(
      (url) => url.pathname.endsWith(directory),
      async (route) => {
        await delay;
        await route.continue();
      },
    );
    await page.goto(`/p/${p53}`);
    try {
      await expect(page.getByRole("heading", { name: "Sequence length" })).toBeVisible();
      await expect(page.getByText("Reading the UniProt annotations…")).toBeVisible();
      expect(ranges).toEqual([]);
    } finally {
      resume();
    }
    const annotations = page.getByRole("region", { name: "Function and annotations" });
    await expect(annotations.getByRole("link", { name: /Entry version/ })).toHaveAttribute(
      "href",
      `https://rest.uniprot.org/unisave/${p53}?format=txt&versions=${row.entry_version}`,
    );
    await expect(annotations.locator(".an-function > p")).not.toContainText("PubMed:");
    await annotations.getByText("Read complete function and evidence", { exact: true }).click();
    await expect(annotations.getByText(fn.text, { exact: true })).toBeVisible();
    await annotations
      .getByText(/^Cited evidence/)
      .first()
      .click();
    await expect(
      annotations.getByRole("link", { name: fn.evidence[0].code, exact: true }).first(),
    ).toBeVisible();
    await annotations.getByText("Subcellular location", { exact: true }).click();
    await expect(annotations).toContainText(location);
    await annotations.getByText("Disease involvement", { exact: true }).click();
    await expect(annotations).toContainText(disease.name);
    await annotations.getByText(/^Keywords \(/).click();
    await expect(
      annotations.getByRole("link", { name: keyword.keyword, exact: true }),
    ).toBeVisible();
    await annotations.getByText(/^Sequence features \(/).click();
    await annotations.getByText(/^DNA-binding region \(/).click();
    await expect(
      annotations.getByText(`${feature.begin}–${feature.end}`, { exact: true }),
    ).toBeVisible();
    expect(ranges).toHaveLength(2);
    expect(ranges[1]).toBe(`bytes=${offset}-${offset + size - 1}`);
    const canvas = page.locator(".bb-plate canvas");
    await expect(canvas).toBeVisible();
    const drawing = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
    const original = await drawing();
    await page.getByText("Locate a curated sequence feature", { exact: true }).click();
    await page.getByLabel(/^Feature within residues/).selectOption(String(feature.ordinal));
    await expect(page.getByText(/^Marked in magenta/)).toContainText(
      `${feature.begin}–${feature.end}`,
    );
    await expect.poll(drawing).not.toBe(original);
  });
  test("titin offers only exact features wholly in each matching fragment and clears the previous mark", async ({
    page,
  }) => {
    const accession = "Q8WZ42";
    const { row } = record(edition, accession);
    const release = readBuiltRelease(edition);
    const i = release.proteins.findIndex((p) => p.accession === accession);
    const file = release.manifest.files[`structure-${Math.floor(i / 256)}`];
    if (!file) throw Error("Missing titin model index");
    const index = JSON.parse(readBuiltFile(file.path, edition).toString());
    const models = index.rows[i - index.first_row].models as {
      fragment: number;
      start: number;
      end: number;
      sequence_match: boolean;
    }[];
    expect(models.length).toBeGreaterThan(1);
    await page.goto(`/p/${accession}`);
    for (const [position, model] of models.slice(0, 2).entries()) {
      expect(model.sequence_match).toBe(true);
      const features = row.features.filter(
        (f) =>
          !f.location_sequence &&
          f.begin_status === "certain" &&
          f.end_status === "certain" &&
          f.begin !== undefined &&
          f.end !== undefined &&
          f.begin >= model.start &&
          f.end <= model.end,
      );
      expect(
        row.features.some(
          (f) =>
            f.begin !== undefined &&
            f.end !== undefined &&
            f.begin <= model.end &&
            f.end > model.end,
        ),
      ).toBe(true);
      await page.getByLabel("Model fragment").selectOption(String(model.fragment));
      await page.getByText("Locate a curated sequence feature", { exact: true }).click();
      const select = page.getByLabel(/^Feature within residues/);
      await expect(select).toHaveValue("");
      const values = await select
        .locator("option")
        .evaluateAll((options) =>
          options.slice(1).map((option) => Number((option as HTMLOptionElement).value)),
        );
      expect(values).toEqual(features.map((f) => f.ordinal));
      const chosen = features[0];
      if (!chosen) throw Error("Missing compatible titin feature");
      if (position === 0) {
        await select.selectOption(String(chosen.ordinal));
        await expect(page.getByText(/^Marked in magenta/)).toBeVisible();
      } else await expect(page.getByText(/^Marked in magenta/)).toHaveCount(0);
    }
    const first = models[0],
      second = models[1];
    if (!first || !second) throw Error("Missing model pieces");
    const outside = row.features.find(
      (f) =>
        f.begin !== undefined &&
        f.end !== undefined &&
        !f.location_sequence &&
        f.begin_status === "certain" &&
        f.end_status === "certain" &&
        first.start <= f.begin &&
        f.end < second.start,
    );
    if (!outside) throw Error("Missing exact feature unique to the first piece");
    const label =
      outside.begin === outside.end ? String(outside.begin) : `${outside.begin}–${outside.end}`;
    await page.getByText(/^Sequence features \(/).click();
    const annotations = page.getByRole("region", { name: "Function and annotations" });
    await annotations
      .locator("summary")
      .filter({ hasText: new RegExp(`^${outside.type} \\(`) })
      .click();
    await annotations
      .getByRole("button", {
        name: `Show on predicted structure: ${outside.type}, ${label}`,
        exact: true,
      })
      .first()
      .click();
    await expect(page.getByLabel("Model fragment")).toHaveValue(String(first.fragment));
    await expect(page.getByText(/^Marked in magenta/)).toContainText(label);
  });

  test("a damaged protein annotation range fails closed while the record and structure remain available", async ({
    page,
  }) => {
    const { pack, offset, size } = record(edition, p53);
    await page.route(
      (url) => url.pathname.endsWith(pack),
      async (route) => {
        if (route.request().headers().range !== `bytes=${offset}-${offset + size - 1}`)
          return route.continue();
        const result = await route.fetch();
        const bytes = Buffer.from(await result.body());
        bytes[0] = (bytes[0] ?? 0) ^ 1;
        return route.fulfill({ response: result, body: bytes });
      },
    );
    await page.goto(`/p/${p53}`);
    await expect(
      page.getByText("The UniProt annotations could not be verified for this edition."),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sequence length" })).toBeVisible();
    await expect(page.getByText("Read complete function and evidence")).toHaveCount(0);
    await expect(page.locator(".bb-plate canvas")).toBeVisible();
  });
  test("a reviewed record with gaps shares no disease or function by inference", async ({
    page,
  }) => {
    const accession = "A0A087WUL8";
    const { row } = record(edition, accession);
    expect(row.comments.filter((c) => c.type === "function")).toEqual([]);
    expect(row.diseases).toEqual([]);
    await page.goto(`/p/${accession}`);
    await expect(page.getByText(/UniProt recorded no function statement/)).toBeVisible();
    await page.getByText("Disease involvement", { exact: true }).click();
    await expect(page.getByText(/UniProt recorded no disease involvement/)).toBeVisible();
  });
  test("a retained manifest without annotations never opens a newer edition's files", async ({
    page,
  }) => {
    const old = JSON.parse(readBuiltFile("manifest.json", edition).toString());
    for (const key of Object.keys(old.files))
      if (key === "curated" || key.startsWith("annotations-")) delete old.files[key];
    const bytes = Buffer.from(JSON.stringify(old)),
      pin = digest(bytes);
    await page.route(
      (url) => url.pathname.endsWith(`manifest.${pin}.json`),
      (route) => route.fulfill({ body: bytes, contentType: "application/json" }),
    );
    const requested: string[] = [];
    page.on("request", (req) => requested.push(new URL(req.url()).pathname));
    await page.goto(`/p/${p53}?edition=${edition}&release=${pin}`);
    await expect(
      page.getByText("This edition predates the detailed UniProt annotations."),
    ).toBeVisible();
    expect(requested.filter((p) => /\/(?:curated\.|annotations-)/.test(p))).toEqual([]);
  });
}
