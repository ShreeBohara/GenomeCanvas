import { describe, expect, it } from "vitest";
import { ReleaseError } from "./errors.js";
import { parseManifest } from "./manifest.js";
import { fakeRelease } from "./test-utils.js";

const REMOVE = Symbol("remove");

// Return a copy of the good manifest with one value replaced or removed.
function withChange(path: readonly string[], value: unknown): unknown {
  const manifest = structuredClone(fakeRelease().manifest);
  let node: Record<string, unknown> = manifest;
  for (const key of path.slice(0, -1)) node = node[key] as Record<string, unknown>;
  const last = path[path.length - 1] as string;
  if (value === REMOVE) delete node[last];
  else node[last] = value;
  return manifest;
}

function detailOf(value: unknown): string {
  try {
    parseManifest(value);
  } catch (error) {
    if (error instanceof ReleaseError && error.code === "manifest_invalid") return error.detail;
    throw error;
  }
  throw new Error("expected manifest_invalid");
}

describe("parseManifest", () => {
  it("returns a typed manifest with what the page shows", () => {
    const manifest = parseManifest(fakeRelease().manifest);
    expect(manifest.rowCount).toBe(3);
    expect(manifest.placedCount).toBe(2);
    expect(manifest.sample).toBe(true);
    expect(manifest.sampleNotice).toBe("Sample data.");
    expect(manifest.categories.map((c) => c.label)).toEqual([
      "Enzyme",
      "Gene regulation and DNA binding",
      "Structure and movement",
    ]);
    expect(manifest.limits).toEqual(["Distances between far-apart groups are not meaningful."]);
    expect(manifest.map).toEqual({
      kind: "predicted",
      method: "t-SNE, cosine, perplexity 50, PCA initialisation",
      neighboursKeptAt10: 0.532,
    });
    expect(manifest.sources).toEqual([
      {
        id: "uniprot",
        name: "UniProt Knowledgebase",
        version: "2026_04",
        licence: "CC-BY-4.0",
        licenceUrl: "https://www.uniprot.org/help/license",
        attribution: "UniProtKB/Swiss-Prot release 2026_04, CC BY 4.0.",
      },
    ]);
    expect(manifest.files.points.format).toBe("points/1");
    expect(manifest.files.unplaced.format).toBe("unplaced/0");
  });

  it.each<[string, readonly string[], unknown, string]>([
    ["the retired format", ["format"], "release/0", "format"],
    ["a negative row count", ["row_count"], -1, "row_count"],
    ["a fractional row count", ["row_count"], 1.5, "row_count"],
    ["more placed than rows", ["placed_count"], 4, "placed_count"],
    ["no placed count", ["placed_count"], REMOVE, "placed_count"],
    ["a sample with no notice", ["sample_notice"], REMOVE, "sample_notice"],
    ["a contradictory profile", ["profile"], "full", "profile"],
    ["a missing sample flag", ["sample"], REMOVE, "sample"],
    ["no categories", ["categories"], [], "categories"],
    [
      "a repeated category",
      ["categories"],
      [
        { id: "enzyme", label: "Enzyme" },
        { id: "enzyme", label: "Again" },
      ],
      "repeats",
    ],
    ["no limits", ["limits"], [], "limits"],
    ["a blank limit", ["limits"], ["  "], "limits[0]"],
    ["a map that is not predicted", ["map", "kind"], "measured", "map.kind"],
    [
      "a share above one",
      ["map", "layout", "compared", "tsne_50", "neighbours_kept_at_10"],
      53.2,
      "from 0 to 1",
    ],
    ["a chosen layout that was not measured", ["map", "layout", "chosen"], "umap", "compared.umap"],
    ["a source with no licence", ["sources", "uniprot", "licence"], REMOVE, "licence"],
    [
      "a licence address that is not https",
      ["sources", "uniprot", "licence_url"],
      "javascript:alert(1)",
      "https",
    ],
    ["a path with a folder", ["files", "points", "path"], "../points.bin", "file name"],
    ["an absolute address", ["files", "points", "path"], "https://example.org/p.bin", "file name"],
    ["a short hash", ["files", "points", "sha256"], "abc", "SHA-256"],
    ["the retired points format", ["files", "points", "format"], "points/0", "points/1"],
    [
      "the retired index format",
      ["files", "proteins", "format"],
      "protein-index/0",
      "protein-index/1",
    ],
    ["a missing groups file", ["files", "groups"], REMOVE, "files.groups"],
    ["a groups format no reader knows", ["files", "groups", "format"], "groups/3", "groups/2"],
    ["a missing unplaced list", ["files", "unplaced"], REMOVE, "files.unplaced"],
  ])("rejects %s", (_, path, value, expected) => {
    expect(detailOf(withChange(path, value))).toContain(expected);
  });

  it.each(["groups/0", "groups/1", "groups/2"])(
    "reads an edition whose groups file is %s",
    (format) => {
      const manifest = parseManifest(withChange(["files", "groups", "format"], format));
      expect(manifest.files.groups.format).toBe(format);
    },
  );

  it("rejects something that is not an object", () => {
    expect(detailOf([])).toContain("not a JSON object");
  });
});
