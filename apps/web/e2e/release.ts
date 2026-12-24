// Reads a built atlas release from disk exactly as the Forge wrote it, so the
// tests compare the page with what was built, not with numbers typed here.
import { readFileSync } from "node:fs";
import { decodePoints } from "@genomecanvas/query";

export interface BuiltProtein {
  readonly accession: string;
  readonly gene_symbol: string | null;
  readonly name: string | null;
  readonly category: string;
  readonly group: number | null;
}

export interface BuiltRelease {
  /** The release's name, which is also its folder under /release/. */
  readonly name: string;
  readonly manifest: {
    readonly row_count: number;
    readonly placed_count: number;
    readonly sample: boolean;
    readonly sample_notice?: string;
    readonly limits: readonly string[];
    readonly categories: readonly { readonly id: string; readonly label: string }[];
    readonly sources: Readonly<
      Record<string, { name: string; version: string; licence: string; licence_url: string }>
    >;
    readonly files: Readonly<Record<string, { path: string }>>;
  };
  readonly rowCount: number;
  readonly placedCount: number;
  readonly pointsPath: string;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly category: Uint8Array;
  readonly proteins: readonly BuiltProtein[];
  readonly unplaced: readonly {
    readonly accession: string;
    readonly row: number;
    readonly reason: string;
    readonly same_gene_placed: readonly string[];
  }[];
  readonly groups: readonly {
    readonly group: number;
    readonly size: number;
    readonly label: string | null;
    readonly place: { readonly accession: string; readonly at: readonly [number, number] };
    readonly terms: readonly { q_value: number }[];
  }[];
}

/** One name of `other-names`, on the row that carries it, with its sources' labels. */
export interface BuiltOtherName {
  readonly row: number;
  readonly name: string;
  readonly sources: readonly string[];
  /** Whether it names the protein, or only a part of it. */
  readonly of: "protein" | "part";
}

export function readOtherNames(release: BuiltRelease): BuiltOtherName[] {
  const path = release.manifest.files["other-names"]?.path;
  if (path === undefined) throw new Error(`${release.name} has no other names`);
  const file = JSON.parse(readBuiltFile(path, release.name).toString("utf8")) as {
    names: (string | number)[][];
    sources: { bit: number; label: string; of: "protein" | "part" }[];
  };
  return file.names.flatMap((list, row) =>
    list.flatMap((name, i) => {
      if (typeof name !== "string") return [];
      const mask = Number(list[i + 1]);
      const given = file.sources.filter((s) => (mask & s.bit) !== 0);
      const of = given.some((s) => s.of === "protein") ? "protein" : "part";
      const sources = given.filter((s) => s.of === of).map((s) => s.label);
      return [{ row, name, sources, of }];
    }),
  );
}

export function releaseFolder(name: string): URL {
  return new URL(`../../../build/release/${name}/`, import.meta.url);
}

export function readBuiltRelease(name = "atlas-sample"): BuiltRelease {
  const folder = releaseFolder(name);
  const json = (file: string) => JSON.parse(readFileSync(new URL(file, folder), "utf8"));
  const manifest = json("manifest.json");
  const bytes = readFileSync(new URL(manifest.files.points.path, folder));
  const points = decodePoints(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    { rowCount: manifest.row_count, placedCount: manifest.placed_count },
  );
  return {
    name,
    manifest,
    rowCount: manifest.row_count,
    placedCount: manifest.placed_count,
    pointsPath: manifest.files.points.path,
    x: points.x,
    y: points.y,
    category: points.category,
    proteins: json(manifest.files.proteins.path).rows,
    unplaced: json(manifest.files.unplaced.path).rows,
    groups: json(manifest.files.groups.path).groups,
  };
}

export function isPlacedRow(release: BuiltRelease, row: number): boolean {
  return !Number.isNaN(release.x[row]);
}

/** The placed row whose nearest placed neighbour is farthest away: the least ambiguous one to hover. */
export function loneliestRow(release: BuiltRelease): number {
  let best = -1;
  let bestDistance = -1;
  for (let i = 0; i < release.rowCount; i++) {
    if (!isPlacedRow(release, i)) continue;
    let nearest = Number.POSITIVE_INFINITY;
    for (let j = 0; j < release.rowCount; j++) {
      if (i === j || !isPlacedRow(release, j)) continue;
      const d = Math.hypot(
        (release.x[i] as number) - (release.x[j] as number),
        (release.y[i] as number) - (release.y[j] as number),
      );
      nearest = Math.min(nearest, d);
    }
    if (nearest > bestDistance) {
      bestDistance = nearest;
      best = i;
    }
  }
  return best;
}

/** A file of the built release, byte for byte as the Forge wrote it. */
export function readBuiltFile(name: string, release = "atlas-sample"): Buffer {
  return readFileSync(new URL(name, releaseFolder(release)));
}

export function rowOf(release: BuiltRelease, accession: string): number {
  const row = release.proteins.findIndex((p) => p.accession === accession);
  if (row < 0) throw new Error(`${accession} is not in ${release.name}`);
  return row;
}
