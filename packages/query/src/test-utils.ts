// Builders for tests only: a points file and a release served by a fake fetch.
import { createHash } from "node:crypto";

/** A row is [x, y, category]; null in x or y is written as NaN. */
export type PointRow = readonly [number | null, number | null, number];

export function encodePoints(
  rows: readonly PointRow[],
  overrides: { magic?: string; version?: number; count?: number } = {},
): ArrayBuffer {
  const n = rows.length;
  const buffer = new ArrayBuffer(16 + 9 * n);
  const view = new DataView(buffer);
  const magic = overrides.magic ?? "GCPT";
  for (let i = 0; i < 4; i++) view.setUint8(i, magic.charCodeAt(i));
  view.setUint16(4, overrides.version ?? 1, true);
  view.setUint16(6, 16, true);
  view.setUint32(8, overrides.count ?? n, true);
  rows.forEach(([x, y, c], i) => {
    view.setFloat32(16 + 4 * i, x ?? Number.NaN, true);
    view.setFloat32(16 + 4 * n + 4 * i, y ?? Number.NaN, true);
    view.setUint8(16 + 8 * n + i, c);
  });
  return buffer;
}

export function fromHex(hex: string): ArrayBuffer {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16);
  return bytes.buffer;
}

export function sha256(data: ArrayBuffer | Uint8Array): string {
  return createHash("sha256")
    .update(new Uint8Array(data instanceof Uint8Array ? data : new Uint8Array(data)))
    .digest("hex");
}

type Json = Record<string, unknown>;

/** The documents of a small release, before they are encoded and hashed. */
export interface FakeDocuments {
  points: PointRow[];
  proteins: Json;
  groups: Json;
  unplaced: Json;
  /** Null for an edition published before other names were. */
  otherNames: Json | null;
  manifest: Json;
}

export interface FakeRelease {
  readonly files: Map<string, Uint8Array>;
  readonly manifest: Json;
}

/**
 * Three proteins in accession order: TP53 and BRCA1 placed in group 0, titin not
 * placed because of its length. The same shape as a real atlas release.
 */
export function fakeDocuments(): FakeDocuments {
  return {
    points: [
      [1.5, -2, 1],
      [0.25, 4, 0],
      [null, null, 2],
    ],
    proteins: {
      format: "protein-index/1",
      rows: [
        {
          accession: "P04637",
          annotation_score: 5,
          category: "gene_regulation",
          gene_symbol: "TP53",
          group: 0,
          length: 393,
          name: "Cellular tumor antigen p53",
        },
        {
          accession: "P38398",
          annotation_score: 5,
          category: "enzyme",
          gene_symbol: "BRCA1",
          group: 0,
          length: 1863,
          name: "Breast cancer type 1 susceptibility protein",
        },
        {
          accession: "Q8WZ42",
          annotation_score: 5,
          category: "structural",
          gene_symbol: "TTN",
          group: null,
          length: 34350,
          name: "Titin",
        },
      ],
    },
    groups: {
      format: "groups/2",
      rule: {
        broad_terms: [
          {
            reason: "a modification found on unrelated proteins",
            term: "Phosphoprotein",
            term_id: "KW-0597",
          },
        ],
        count_min: 3,
        coverage_min: 0.2,
        fold_min: 2,
        q_max: 0.01,
        rewordings: [
          {
            reason: "drops the qualifier after the comma",
            term: "DNA-binding transcription factor activity, RNA polymerase II-specific",
            term_id: "GO:0000981",
            wording: "DNA-binding transcription factor activity",
          },
        ],
      },
      groups: [
        {
          group: 0,
          label: "DNA damage",
          place: { accession: "P04637", at: [1.5, -2], nearest: 2, own: 2 },
          name: {
            count: 2,
            fold: 40,
            p_value: 0,
            q_value: 0,
            rank: 2,
            source: "keyword",
            term: "DNA damage",
            term_id: "KW-0227",
            text: "DNA damage",
            wording: "verbatim",
          },
          size: 2,
          terms: [
            {
              broad: true,
              count: 2,
              fold: 3,
              names_group: null,
              p_value: 0,
              q_value: 0,
              rank: 1,
              source: "keyword",
              term: "Phosphoprotein",
              term_id: "KW-0597",
            },
            {
              broad: false,
              count: 2,
              fold: 40,
              names_group: 0,
              p_value: 0,
              q_value: 0,
              rank: 2,
              source: "keyword",
              term: "DNA damage",
              term_id: "KW-0227",
            },
          ],
        },
      ],
    },
    unplaced: {
      format: "unplaced/0",
      rows: [
        {
          accession: "Q8WZ42",
          reason: "Longer than 12,000 residues.",
          reason_code: "longer_than_12000",
          row: 2,
          same_gene_placed: [],
        },
      ],
    },
    otherNames: {
      format: "other-names/1",
      kind: "curated",
      names: [["P53", 9], ["BRCC1", 8, "RNF53", 11], []],
      sources: [
        {
          bit: 1,
          id: "uniprot_gene",
          label: "UniProt gene name",
          of: "protein",
          source: "uniprot",
        },
        {
          bit: 2,
          id: "uniprot_protein",
          label: "UniProt protein name",
          of: "protein",
          source: "uniprot",
        },
        { bit: 4, id: "hgnc_symbol", label: "HGNC approved symbol", of: "protein", source: "hgnc" },
        { bit: 8, id: "hgnc_alias", label: "HGNC alias", of: "protein", source: "hgnc" },
        {
          bit: 16,
          id: "hgnc_previous",
          label: "HGNC previous symbol",
          of: "protein",
          source: "hgnc",
        },
      ],
    },
    manifest: {
      format: "release/1",
      release: "test",
      profile: "sample",
      row_count: 3,
      placed_count: 2,
      sample: true,
      sample_notice: "Sample data.",
      categories: [
        { id: "enzyme", label: "Enzyme" },
        { id: "gene_regulation", label: "Gene regulation and DNA binding" },
        { id: "structural", label: "Structure and movement" },
      ],
      limits: ["Distances between far-apart groups are not meaningful."],
      map: {
        kind: "predicted",
        layout: {
          chosen: "tsne_50",
          method: "t-SNE, cosine, perplexity 50, PCA initialisation",
          compared: { tsne_50: { neighbours_kept_at_10: 0.532 } },
        },
      },
      sources: {
        uniprot: {
          attribution: "UniProtKB/Swiss-Prot release 2026_04, CC BY 4.0.",
          licence: "CC-BY-4.0",
          licence_url: "https://www.uniprot.org/help/license",
          name: "UniProt Knowledgebase",
          version: "2026_04",
        },
      },
    },
  };
}

function entry(stem: string, ext: string, data: Uint8Array, format: string) {
  const hash = sha256(data);
  return {
    path: `${stem}.${hash.slice(0, 16)}.${ext}`,
    bytes: data.byteLength,
    sha256: hash,
    format,
  };
}

/** The fake groups document as an older edition wrote it, in `groups/1`: the mean, no place. */
export function groupsVersion1(): Json {
  const document = structuredClone(fakeDocuments().groups);
  const groups = (document.groups as Json[]).map(({ place: _, ...group }) => ({
    ...group,
    centre: [0.875, 1],
  }));
  return { ...document, format: "groups/1", groups };
}

/** The fake groups document as an older edition wrote it, in `groups/0`. */
export function groupsVersion0(): Json {
  return {
    format: "groups/0",
    rule: {},
    groups: [
      {
        centre: [0.875, 1],
        group: 0,
        label: "DNA damage",
        label_source: "keyword",
        label_term_id: "KW-0227",
        size: 2,
        terms: [
          {
            count: 2,
            fold: 40,
            p_value: 0,
            q_value: 0,
            rank: 1,
            source: "keyword",
            term: "DNA damage",
            term_id: "KW-0227",
          },
        ],
      },
    ],
  };
}

/** Encode and hash the documents into a release folder. `change` edits them first. */
export function fakeRelease(change: (documents: FakeDocuments) => void = () => {}): FakeRelease {
  const documents = fakeDocuments();
  change(documents);
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
  const data = {
    points: new Uint8Array(encodePoints(documents.points)),
    proteins: json(documents.proteins),
    groups: json(documents.groups),
    unplaced: json(documents.unplaced),
  };
  const files = {
    points: entry("points", "bin", data.points, "points/1"),
    proteins: entry("proteins", "json", data.proteins, "protein-index/1"),
    groups: entry("groups", "json", data.groups, String(documents.groups.format)),
    unplaced: entry("unplaced", "json", data.unplaced, "unplaced/0"),
  };
  const others = documents.otherNames === null ? null : json(documents.otherNames);
  const othersFile =
    others === null
      ? null
      : entry("other-names", "json", others, String(documents.otherNames?.format));
  const manifest = {
    ...documents.manifest,
    files: {
      ...files,
      ...(othersFile === null ? {} : { "other-names": othersFile }),
      ...(documents.manifest.files as Json),
    },
  };
  const map = new Map<string, Uint8Array>([
    [files.points.path, data.points],
    [files.proteins.path, data.proteins],
    [files.groups.path, data.groups],
    [files.unplaced.path, data.unplaced],
    ["manifest.json", json(manifest)],
  ]);
  if (others !== null && othersFile !== null) map.set(othersFile.path, others);
  return { files: map, manifest };
}

export function fakeFetch(files: Map<string, Uint8Array>): typeof fetch {
  return async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const name = url.pathname.split("/").pop() ?? "";
    const body = files.get(name);
    if (body === undefined) return new Response("not found", { status: 404 });
    return new Response(body.slice(), { status: 200 });
  };
}
