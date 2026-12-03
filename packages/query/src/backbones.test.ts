import { isUniProtAccession } from "@genomecanvas/protocol";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  type BackboneModel,
  confidenceBand,
  loadBackbone,
  loadStructureRecord,
} from "./backbones.js";
import { parseManifest } from "./manifest.js";
import type { ProteinRecord } from "./proteins.js";
import { fakeRelease, fromHex, sha256 } from "./test-utils.js";

const vector = JSON.parse(
  readFileSync(new URL("../../protocol/vectors/backbones-1.json", import.meta.url), "utf8"),
) as { hex: string; sha256: string; rows: number[][] };
const data = fromHex(vector.hex);
const folder = new URL("https://example.org/edition/");
const model: BackboneModel = {
  fragment: 1,
  start: 1,
  end: 2,
  offset: 14,
  bytes: 28,
  sha256: vector.sha256,
  mean: 70.06,
  confidence: [0, 1, 1, 0],
  secondary: [1, 0, 1],
  sequenceMatch: true,
  sequenceNote: "The model sequence matches this protein.",
};
const pack = {
  path: "pack.0000000000000000.bin",
  bytes: 70,
  sha256: "0".repeat(64),
  format: "backbones/1",
};
const accession = "P04637";
if (!isUniProtAccession(accession)) throw new Error("Invalid test accession");
const protein: ProteinRecord = {
  accession,
  name: null,
  geneSymbol: null,
  category: 0,
  annotationScore: null,
  length: 2,
  group: null,
};
const rawModel = {
  ...model,
  sequence_match: true,
  sequence_note: model.sequenceNote,
  mean_plddt: model.mean,
  confidence_counts: model.confidence,
  secondary_counts: model.secondary,
};
const record = { accession: protein.accession, status: "single", reason: null, models: [rawModel] };
const rangeHeaders = { "content-range": "bytes 14-41/70", "content-length": "28" };
const rangeResponse = (body: ArrayBuffer = data) =>
  new Response(body, { status: 206, headers: rangeHeaders });

function withBlock(raw: unknown, first = 256) {
  const block = { format: "structure-index/1", first_row: first, rows: [raw] };
  const bytes = new TextEncoder().encode(JSON.stringify(block));
  const hash = sha256(bytes);
  const index = {
    path: `structure-1.${hash.slice(0, 16)}.json`,
    bytes: bytes.length,
    sha256: hash,
    format: block.format,
  };
  const base = parseManifest(fakeRelease().manifest);
  const manifest = {
    ...base,
    rowCount: 257,
    sources: [
      ...base.sources,
      {
        id: "alphafold-db",
        name: "AlphaFold DB",
        version: "test edition",
        licence: "CC BY",
        licenceUrl: "https://example.org",
        attribution: "Example",
      },
    ],
    structureFiles: { backbones: pack, "structure-1": index, "structure-0": null },
  };
  const fetch = vi.fn(async (_input: RequestInfo | URL) => new Response(bytes));
  return { manifest, fetch, index };
}

describe("the selected structure index", () => {
  it("loads only the selected block and binds its metadata to the requested row", async () => {
    const { manifest, fetch, index } = withBlock(record);
    const result = await loadStructureRecord(folder, manifest, 256, protein, { fetch });
    expect(result).toMatchObject({ status: "single", models: [model] });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls.flat()[0])).toContain(index.path);
  });
  it("explains missing and pre-structure editions separately", async () => {
    const { manifest, fetch } = withBlock({
      ...record,
      status: "missing",
      reason: "No model for the cited sequence.",
      models: [],
    });
    expect(
      await loadStructureRecord(folder, parseManifest(fakeRelease().manifest), 0, protein, {
        fetch,
      }),
    ).toEqual({ status: "historic" });
    expect(fetch).not.toHaveBeenCalled();
    expect(await loadStructureRecord(folder, manifest, 256, protein, { fetch })).toMatchObject({
      status: "missing",
      reason: "No model for the cited sequence.",
    });
  });
  it("refuses an absent descriptor on an edition with model evidence", async () => {
    const { manifest, fetch } = withBlock(record);
    await expect(
      loadStructureRecord(
        folder,
        { ...manifest, structureFiles: { backbones: pack } },
        256,
        protein,
        { fetch },
      ),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([
    ["wrong accession", { ...record, accession: "P38398" }],
    ["empty model list", { ...record, models: [] }],
    ["impossible range", { ...record, models: [{ ...rawModel, offset: 56 }] }],
    ["confidence total", { ...record, models: [{ ...rawModel, confidence_counts: [0, 0, 1, 0] }] }],
    [
      "invalid secondary counts",
      { ...record, models: [{ ...rawModel, secondary_counts: [-1, 2, 1] }] },
    ],
    ["inconsistent length", { ...record, models: [{ ...rawModel, end: 3 }] }],
    ["one alleged fragment", { ...record, status: "fragments" }],
    [
      "single model ends early",
      {
        ...record,
        models: [
          {
            ...rawModel,
            end: 1,
            bytes: 14,
            confidence_counts: [1, 0, 0, 0],
            secondary_counts: [1, 0, 0],
          },
        ],
      },
    ],
    ["missing first piece", { ...record, models: [{ ...rawModel, fragment: 2 }] }],
    ["duplicate fragment", { ...record, status: "fragments", models: [rawModel, rawModel] }],
  ])("rejects %s before asking for coordinates", async (_, raw) => {
    const { manifest, fetch } = withBlock(raw);
    await expect(loadStructureRecord(folder, manifest, 256, protein, { fetch })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("refuses a shifted block and an equal-length file with an incorrect digest", async () => {
    const { manifest, fetch } = withBlock(record, 255);
    await expect(loadStructureRecord(folder, manifest, 256, protein, { fetch })).rejects.toThrow(
      "block",
    );
    const real = await fetch(folder);
    const bytes = new Uint8Array(await real.arrayBuffer());
    bytes[2] = (bytes[2] ?? 0) ^ 1;
    await expect(
      loadStructureRecord(folder, manifest, 256, protein, {
        fetch: async () => new Response(bytes),
      }),
    ).rejects.toThrow("hash");
  });
});

describe("verified backbone ranges", () => {
  it("decodes the shared little-endian vector and preserves the abort signal", async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => rangeResponse());
    const { signal } = new AbortController();
    const result = await loadBackbone(folder, pack, model, { fetch, signal });
    expect(result.map((r) => [r.x * 1000, r.y * 1000, r.z * 1000, r.score * 100])).toEqual(
      vector.rows,
    );
    expect(fetch).toHaveBeenCalledWith(new URL(pack.path, folder), {
      headers: { Range: "bytes=14-41" },
      signal,
    });
    expect([49.99, 50, 69.99, 70, 90, 90.01].map(confidenceBand)).toEqual([3, 2, 2, 1, 1, 0]);
  });
  it("cancels an ignored Range header without consuming or retrying the full response", async () => {
    const cancel = vi.fn();
    const fetch = vi.fn(async () => new Response(new ReadableStream({ cancel }), { status: 200 }));
    await expect(loadBackbone(folder, pack, model, { fetch })).rejects.toThrow(
      "requested backbone range",
    );
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });
  it.each([
    ["offset", { "content-range": "bytes 0-27/70" }],
    ["total", { "content-range": "bytes 14-41/71" }],
    ["length", { "content-length": "70" }],
    ["encoding", { "content-encoding": "gzip" }],
  ])("rejects wrong response %s", async (_, headers) => {
    const fetch = async () =>
      new Response(data, { status: 206, headers: { ...rangeHeaders, ...headers } });
    await expect(loadBackbone(folder, pack, model, { fetch })).rejects.toThrow();
  });
  it.each([27, 29])("bounds and verifies the actual response length (%d bytes)", async (length) => {
    const fetch = async () =>
      new Response(new ArrayBuffer(length), { status: 206, headers: rangeHeaders });
    await expect(loadBackbone(folder, pack, model, { fetch })).rejects.toThrow(/size|Incomplete/);
  });
  it("detects changed coordinates even when the body and valid HTTP headers keep their length", async () => {
    const changed = data.slice(0);
    new DataView(changed).setInt32(0, 1249, true);
    await expect(
      loadBackbone(folder, pack, model, { fetch: async () => rangeResponse(changed) }),
    ).rejects.toThrow("digest");
  });
  it("refuses out-of-band scores and contradictory summary statistics even with a valid digest", async () => {
    const invalid = data.slice(0);
    new DataView(invalid).setUint16(12, 10001, true);
    await expect(
      loadBackbone(
        folder,
        pack,
        { ...model, sha256: sha256(invalid) },
        { fetch: async () => rangeResponse(invalid) },
      ),
    ).rejects.toThrow("residue confidence");
    for (const edited of [{ mean: 90 }, { confidence: [1, 0, 1, 0] }]) {
      await expect(
        loadBackbone(folder, pack, { ...model, ...edited }, { fetch: async () => rangeResponse() }),
      ).rejects.toThrow("confidence disagrees");
    }
  });
});
