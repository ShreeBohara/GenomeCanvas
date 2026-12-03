// A small, valid release folder built in memory, for the upload command's tests.
// Its manifest is `release/1`, and it carries a vectors file the app does not
// read, so the tests show every file a manifest names is uploaded.
import type { LocalFile } from "./plan.js";
import { sha256Hex } from "./plan.js";

function entry(stem: string, ext: string, bytes: Uint8Array, format: string) {
  const sha256 = sha256Hex(bytes);
  return { name: `${stem}.${sha256.slice(0, 16)}.${ext}`, bytes, format, sha256 };
}

export function fakeRelease(indexPadding = 0): LocalFile[] {
  const text = (s: string) => new TextEncoder().encode(s);
  const files = {
    points: entry(
      "points",
      "bin",
      Uint8Array.from({ length: 25 }, (_, i) => i),
      "points/1",
    ),
    proteins: entry(
      "proteins",
      "json",
      text(`{"format":"protein-index/1","rows":[]}\n${" ".repeat(indexPadding)}`),
      "protein-index/1",
    ),
    groups: entry("groups", "json", text('{"format":"groups/0","groups":[]}\n'), "groups/0"),
    unplaced: entry("unplaced", "json", text('{"format":"unplaced/0","rows":[]}\n'), "unplaced/0"),
    vectors: entry(
      "vectors",
      "bin",
      Uint8Array.from({ length: 9 }, (_, i) => 255 - i),
      "vectors-q8/0",
    ),
  };
  const manifest = {
    categories: [{ id: "enzyme", label: "Enzyme" }],
    files: Object.fromEntries(
      Object.entries(files).map(([key, f]) => [
        key,
        { bytes: f.bytes.byteLength, format: f.format, path: f.name, sha256: f.sha256 },
      ]),
    ),
    format: "release/1",
    limits: ["Distances between far-apart groups are not meaningful."],
    map: {
      kind: "predicted",
      layout: {
        chosen: "tsne_50",
        compared: { tsne_50: { neighbours_kept_at_10: 0.5 } },
        method: "t-SNE",
      },
    },
    placed_count: 1,
    release: "sample-v1",
    row_count: 1,
    sample: true,
    sample_notice: "Sample data.",
    sources: {
      uniprot: {
        attribution: "UniProt, CC BY 4.0.",
        licence: "CC-BY-4.0",
        licence_url: "https://www.uniprot.org/help/license",
        name: "UniProt",
        version: "2026_04",
      },
    },
  };
  return [
    { name: "manifest.json", bytes: text(JSON.stringify(manifest)) },
    ...Object.values(files).map((f) => ({ name: f.name, bytes: f.bytes })),
  ];
}
