import { describe, expect, it } from "vitest";
import { ReleaseError } from "./errors.js";
import { parseManifest } from "./manifest.js";
import { loadOtherNames, parseOtherNames } from "./other-names.js";
import { createProteinSearch } from "./search.js";
import { loadRelease } from "./release.js";
import { fakeDocuments, fakeFetch, fakeRelease } from "./test-utils.js";

type Json = Record<string, unknown>;

const THREE = { rowCount: 3 };
const names = () => structuredClone(fakeDocuments().otherNames) as Json;

function refusal(change: (document: Json) => void): string {
  const document = names();
  change(document);
  try {
    parseOtherNames(document, THREE);
  } catch (error) {
    if (error instanceof ReleaseError && error.code === "other_names_invalid") return error.detail;
    throw error;
  }
  throw new Error("expected other_names_invalid");
}

describe("parseOtherNames", () => {
  it("keeps each protein's names in the release's row order, with their sources", () => {
    const parsed = parseOtherNames(names(), THREE);
    expect(parsed.names).toEqual([["P53", 9], ["BRCC1", 8, "RNF53", 11], []]);
    expect(parsed.sources.map((s) => [s.bit, s.label])).toEqual([
      [1, "UniProt gene name"],
      [2, "UniProt protein name"],
      [4, "HGNC approved symbol"],
      [8, "HGNC alias"],
      [16, "HGNC previous symbol"],
    ]);
  });

  it.each<[string, (document: Json) => void, string]>([
    ["another format", (d) => (d.format = "other-names/2"), "other-names/1"],
    ["names nobody curated", (d) => (d.kind = "generated"), "curated"],
    ["a protein too few", (d) => (d.names as unknown[]).pop(), "3 proteins"],
    ["a protein too many", (d) => (d.names as unknown[]).unshift([]), "3 proteins"],
    ["a name without its sources", (d) => ((d.names as unknown[])[0] = ["P53"]), "names[0]"],
    ["a name from no source", (d) => ((d.names as unknown[])[0] = ["P53", 0]), "known source"],
    ["a source nobody lists", (d) => ((d.names as unknown[])[0] = ["P53", 32]), "known source"],
    ["a blank name", (d) => ((d.names as unknown[])[0] = [" ", 1]), "blank"],
    ["sources out of order", (d) => (d.sources as unknown[]).reverse(), "bit"],
    [
      "a source that does not say what its names are for",
      (d) => delete (d.sources as Json[])[1]?.of,
      "sources[1].of",
    ],
    ["a source without a label", (d) => delete (d.sources as Json[])[1]?.label, "label"],
  ])("refuses %s", (_, change, detail) => {
    expect(refusal(change)).toContain(detail);
  });
});

describe("loadOtherNames", () => {
  const base = "https://data.example/r/";

  it("reads the file the manifest names, and nothing reads it with the release", async () => {
    const { files } = fakeRelease();
    const asked: string[] = [];
    const fetch: typeof globalThis.fetch = (input, init) => {
      asked.push(String(input));
      return fakeFetch(files)(input, init);
    };
    const release = await loadRelease(base, { fetch });
    expect(asked.some((url) => url.includes("other-names"))).toBe(false);
    const others = await loadOtherNames(release, { fetch });
    expect(asked.filter((url) => url.includes("other-names"))).toHaveLength(1);
    const found = createProteinSearch(release.details.proteins, others).find("BRCC1");
    expect(found.rows).toEqual([1]);
  });

  it("finds nothing to read in an edition published before other names were", async () => {
    const { files } = fakeRelease((d) => {
      d.otherNames = null;
    });
    const release = await loadRelease(base, { fetch: fakeFetch(files) });
    expect(await loadOtherNames(release, { fetch: fakeFetch(files) })).toBeNull();
  });

  it("refuses a file that is not the one the manifest names", async () => {
    const { files, manifest } = fakeRelease();
    const path = ((manifest.files as Json)["other-names"] as Json).path as string;
    const bytes = files.get(path) as Uint8Array;
    files.set(
      path,
      bytes.map((b) => (b === 0x39 ? 0x38 : b)),
    );
    const map = {
      folder: new URL(base),
      manifest: { ...parseManifest(manifest), sha256: "", fileName: "manifest.json" },
    };
    await expect(loadOtherNames(map, { fetch: fakeFetch(files) })).rejects.toMatchObject({
      code: "hash_mismatch",
    });
  });
});
