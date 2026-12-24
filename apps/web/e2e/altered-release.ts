// A release unlike any real one, built from the sample on disk, so a browser
// test can tell a number the page read from the release from one typed into
// the app: its counts, its measured share, its method, its sources, its limits
// and its notice are all values no real release has. Every file is consistent
// with the others, so the reader's cross-checks accept it.
import { createHash } from "node:crypto";
import { readBuiltFile, readBuiltRelease } from "./release.js";

type Json = Record<string, unknown>;

export interface AlteredRelease {
  /** File name → bytes, as the Worker would serve them under /release/atlas-sample/. */
  readonly files: ReadonlyMap<string, Buffer>;
  readonly rowCount: number;
  readonly placedCount: number;
  /** Placed proteins per class, in the manifest's class order. */
  readonly classCounts: readonly number[];
  readonly groupCount: number;
  readonly share: string;
  readonly method: string;
  readonly limits: readonly string[];
  readonly notice: string;
  /** One protein and the closest list written for it, which no real release gives it. */
  readonly closest: {
    readonly accession: string;
    readonly names: readonly string[];
    readonly similarities: readonly string[];
  };
  readonly sources: readonly { name: string; version: string; licence: string }[];
}

function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function encodePoints(x: ArrayLike<number>, y: ArrayLike<number>, c: ArrayLike<number>): Buffer {
  const n = x.length;
  const out = Buffer.alloc(16 + 9 * n);
  out.write("GCPT", 0, "ascii");
  out.writeUInt16LE(1, 4);
  out.writeUInt16LE(16, 6);
  out.writeUInt32LE(n, 8);
  for (let i = 0; i < n; i++) {
    // NaN stays NaN: a row without a position keeps it.
    out.writeFloatLE(x[i] as number, 16 + 4 * i);
    out.writeFloatLE(y[i] as number, 16 + 4 * n + 4 * i);
    out.writeUInt8(c[i] as number, 16 + 8 * n + i);
  }
  return out;
}

/** For every row the ten rows after it, round the end, and similarities that fall by a hundredth. */
function encodeClosest(rows: number): Buffer {
  const out = Buffer.alloc(60 * rows);
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < 10; i++) {
      out.writeUInt32LE((row + 1 + i) % rows, 60 * row + 4 * i);
      out.writeInt16LE(9_300 - 100 * i, 60 * row + 40 + 2 * i);
    }
  return out;
}

/** The first `rows` rows of the sample, with every manifest figure the page shows replaced. */
export function alteredRelease(rows = 64): AlteredRelease {
  const sample = readBuiltRelease();
  const placed = (i: number) => !Number.isNaN(sample.x[i]);
  const keep = Array.from({ length: rows }, (_, i) => i);
  const placedCount = keep.filter(placed).length;

  const points = encodePoints(
    sample.x.subarray(0, rows),
    sample.y.subarray(0, rows),
    sample.category.subarray(0, rows),
  );
  const proteinRows = sample.proteins.slice(0, rows);
  const members = new Map<number, number>();
  for (const p of proteinRows)
    if (p.group !== null) members.set(p.group, (members.get(p.group) ?? 0) + 1);
  // The sample's own format and naming rule, so the reader checks the names as it would.
  const groupsPath = sample.manifest.files.groups?.path;
  if (groupsPath === undefined) throw new Error("the sample manifest lists no groups file");
  const groupsDocument = JSON.parse(readBuiltFile(groupsPath).toString("utf8")) as Json;
  const groups = (sample.groups as unknown as Json[])
    .filter((g) => members.has(g.group as number))
    .map((g) => {
      const size = members.get(g.group as number) as number;
      // The protein that carries the name may not be among the rows kept.
      const row = proteinRows.findIndex((p) => p.group === g.group);
      const place = {
        accession: proteinRows[row]?.accession,
        at: [sample.x[row], sample.y[row]],
        nearest: 1,
        own: 1,
      };
      return { ...g, size, place };
    });
  const otherNamesPath = sample.manifest.files["other-names"]?.path;
  if (otherNamesPath === undefined) throw new Error("the sample manifest lists no other names");
  const otherNames = JSON.parse(readBuiltFile(otherNamesPath).toString("utf8")) as Json;
  const names = (otherNames.names as unknown[]).slice(0, rows);
  const placedAccessions = new Set(proteinRows.filter((_, i) => placed(i)).map((p) => p.accession));
  const unplaced = sample.unplaced
    .filter((u) => u.row < rows)
    .map((u) => ({
      ...u,
      same_gene_placed: u.same_gene_placed.filter((a) => placedAccessions.has(a)),
    }));

  const closestPack = encodeClosest(rows);
  const directoryPath = sample.manifest.files.closest?.path;
  if (directoryPath === undefined) throw new Error("the sample manifest lists no closest proteins");
  const directory = JSON.parse(readBuiltFile(directoryPath).toString("utf8")) as Json;

  const data: Record<string, [string, string, Buffer]> = {
    closest: [
      "closest",
      "json",
      Buffer.from(JSON.stringify({ ...directory, blocks: [sha256(closestPack)] })),
    ],
    "closest-pack": ["closest-pack", "bin", closestPack],
    points: ["points", "bin", points],
    proteins: [
      "proteins",
      "json",
      Buffer.from(JSON.stringify({ format: "protein-index/1", rows: proteinRows })),
    ],
    groups: ["groups", "json", Buffer.from(JSON.stringify({ ...groupsDocument, groups }))],
    "other-names": ["other-names", "json", Buffer.from(JSON.stringify({ ...otherNames, names }))],
    unplaced: [
      "unplaced",
      "json",
      Buffer.from(JSON.stringify({ format: "unplaced/0", rows: unplaced })),
    ],
  };
  const files = new Map<string, Buffer>();
  const manifest = structuredClone(sample.manifest) as unknown as Json & {
    files: Record<string, Json>;
    map: { layout: { chosen: string; method: string; compared: Record<string, Json> } };
    sources: Record<string, Json>;
  };
  for (const [key, [stem, ext, bytes]] of Object.entries(data)) {
    const hash = sha256(bytes);
    const path = `${stem}.${hash.slice(0, 16)}.${ext}`;
    files.set(path, bytes);
    manifest.files[key] = { ...manifest.files[key], path, bytes: bytes.byteLength, sha256: hash };
  }

  const share = 0.271;
  const method = "a layout method no release has used, written for this test";
  const limits = [
    "A first limit written only for this test.",
    "A second limit written only for this test.",
  ];
  const notice = "A sample notice written only for this test.";
  manifest.row_count = rows;
  manifest.placed_count = placedCount;
  manifest.map.layout.method = method;
  manifest.map.layout.compared[manifest.map.layout.chosen] = { neighbours_kept_at_10: share };
  manifest.limits = limits;
  manifest.sample_notice = notice;
  const sources = Object.entries(manifest.sources).map(([id, s]) => {
    const altered = { ...s, version: `test-version-${id}`, licence: `Test-Licence-${id}` };
    manifest.sources[id] = altered;
    return { name: String(s.name), version: altered.version, licence: altered.licence };
  });
  files.set("manifest.json", Buffer.from(JSON.stringify(manifest)));

  const EGFR = proteinRows.findIndex((p) => p.accession === "P00533");
  if (EGFR < 0) throw new Error("EGFR is not among the rows kept");
  const listed = Array.from({ length: 10 }, (_, i) => proteinRows[(EGFR + 1 + i) % rows]);
  const classCounts = sample.manifest.categories.map(
    (_, c) => keep.filter((i) => placed(i) && sample.category[i] === c).length,
  );
  return {
    files,
    rowCount: rows,
    placedCount,
    classCounts,
    groupCount: groups.length,
    share: `${Math.round(share * 100)}%`,
    method,
    limits,
    notice,
    closest: {
      accession: "P00533",
      names: listed.map((p) => p?.gene_symbol ?? p?.accession ?? ""),
      similarities: listed.map((_, i) => (0.93 - i / 100).toFixed(2)),
    },
    sources,
  };
}
