import { archivedManifestName } from "@genomecanvas/protocol";
import { describe, expect, it, vi } from "vitest";
import { fakeFetch, fakeRelease, sha256 } from "../../../packages/query/src/test-utils.js";
import { readProteinRecord } from "./protein-record.js";

const sample = new URL("https://atlas.example/release/atlas-sample/");

function fixture() {
  const { files } = fakeRelease((documents) => {
    documents.manifest.release = "atlas-sample";
    const rows = documents.proteins.rows as { gene_symbol: string | null }[];
    const [first, second, third] = rows;
    if (!first || !second || !third) throw new Error("Fixture needs three protein records");
    first.gene_symbol = second.gene_symbol;
    third.gene_symbol = null;
  });
  const manifest = files.get("manifest.json");
  if (!manifest) throw new Error("Missing test manifest");
  const digest = sha256(manifest);
  files.set(archivedManifestName(digest), manifest);
  return { files, digest, manifest };
}

describe("accession record links", () => {
  it("opens a bare accession using the checked edition, including records with a shared or missing symbol", async () => {
    const { files, digest } = fixture();
    const fetch = vi.fn(fakeFetch(files));
    for (const [accession, row] of [
      ["P04637", 0],
      ["P38398", 1],
      ["Q8WZ42", 2],
    ] as const) {
      const result = await readProteinRecord(accession, "", sample, { fetch });
      expect(result.status).toBe("ready");
      if (result.status !== "ready") throw new Error(result.message);
      expect(result.row).toBe(row);
      expect(result.details.proteins[row]?.accession).toBe(accession);
      expect(result.map.manifest.fileName).toBe(archivedManifestName(digest));
    }
    expect(String(fetch.mock.calls[0]?.[0])).toBe(new URL("manifest.json", sample).href);
  });

  it("uses an exact older manifest in the configured preview and never consults a newer alias", async () => {
    const { files, digest } = fixture();
    files.set("manifest.json", new TextEncoder().encode("{}"));
    const fetch = vi.fn(fakeFetch(files));
    const preview = new URL("../pr-45/", sample);
    const result = await readProteinRecord(
      "P04637",
      `?edition=atlas-sample&release=${digest}`,
      preview,
      { fetch },
    );
    expect(result.status).toBe("ready");
    const urls = fetch.mock.calls.map(([url]) => String(url));
    expect(urls[0]).toBe(new URL(archivedManifestName(digest), preview).href);
    expect(urls).not.toContain(new URL("manifest.json", preview).href);
    expect(urls.every((url) => url.startsWith(preview.href))).toBe(true);
  });

  it("preserves exact citation bytes when a mirror only serves the alias", async () => {
    const { files, digest, manifest } = fixture();
    files.delete(archivedManifestName(digest));
    const result = await readProteinRecord("Q8WZ42", "", sample, { fetch: fakeFetch(files) });
    if (result.status !== "ready") throw new Error(result.message);
    expect(await result.map.manifest.snapshot?.text()).toBe(new TextDecoder().decode(manifest));
  });

  it("refuses malformed and conflicting links before any release request", async () => {
    const pin = "f".repeat(64);
    const fetch = vi.fn(fakeFetch(new Map()));
    for (const [accession, query] of [
      ["TP53", ""],
      ["P04637", "?edition=atlas-full"],
      ["P04637", `?release=${pin}`],
      ["P04637", "?edition=atlas-sample&release=short"],
      ["P04637", `?edition=../pr-12&release=${pin}`],
      ["P04637", `?edition=atlas-sample&release=${pin}&release=${pin}`],
      ["P04637", `?edition=atlas-sample&release=${pin}&step=titin`],
      ["P04637", "?focus=Q8WZ42"],
    ] as const)
      expect((await readProteinRecord(accession, query, sample, { fetch })).status).toBe("refused");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires a UniProt attribution and predicted map evidence", async () => {
    for (const change of ["missing-source", "wrong-kind"]) {
      const { files } = fakeRelease((documents) => {
        documents.manifest.release = "atlas-sample";
        if (change === "missing-source") {
          const sources = documents.manifest.sources as Record<string, unknown>;
          documents.manifest.sources = { hgnc: { ...(sources.uniprot as object), name: "HGNC" } };
        } else {
          const map = documents.manifest.map as Record<string, unknown>;
          map.kind = "measured";
        }
      });
      const result = await readProteinRecord("P04637", "", sample, { fetch: fakeFetch(files) });
      expect(result).toMatchObject({
        status: "refused",
        message: expect.stringContaining(
          change === "missing-source" ? "does not cite UniProt" : "damaged",
        ),
      });
    }
  });

  it("identifies the searched sample and refuses other profiles, missing pins and damaged evidence", async () => {
    const { files, digest } = fixture();
    const fetch = fakeFetch(files);
    expect(await readProteinRecord("P99999", "", sample, { fetch })).toMatchObject({
      status: "refused",
      message: expect.stringMatching(/sample atlas contains 3 proteins.*P99999/),
    });
    expect(
      await readProteinRecord("P04637", `?edition=atlas-full&release=${digest}`, sample, { fetch }),
    ).toMatchObject({
      status: "refused",
      message: expect.stringContaining("different atlas edition"),
    });
    expect(
      await readProteinRecord("P04637", `?edition=atlas-sample&release=${"a".repeat(64)}`, sample, {
        fetch,
      }),
    ).toMatchObject({ status: "refused", message: expect.stringContaining("exact release") });
    const indexFile = [...files.keys()].find((name) => name.startsWith("proteins."));
    if (!indexFile) throw new Error("Missing protein index");
    files.set(indexFile, new Uint8Array(1));
    expect(await readProteinRecord("P04637", "", sample, { fetch })).toMatchObject({
      status: "refused",
      message: expect.stringContaining("damaged"),
    });
  });
});
