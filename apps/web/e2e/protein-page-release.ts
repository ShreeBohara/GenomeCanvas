// Read the Forge's bytes directly so the browser expectations do not share the
// application's reader, coordinate decoding, comparison, or digest logic.
import { createHash } from "node:crypto";
import { readBuiltFile } from "./release.js";

export type EditionName = "atlas-sample" | "atlas-full";
type FileKind = "proteins" | "points" | "unplaced";

interface ReleaseFile {
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
}

interface Manifest {
  readonly sample: boolean;
  readonly row_count: number;
  readonly files: Readonly<Record<FileKind, ReleaseFile>>;
  readonly sources: {
    readonly uniprot: { readonly version: string; readonly attribution: string };
  };
}

interface ProteinRow {
  readonly accession: string;
  readonly name: string | null;
  readonly gene_symbol: string | null;
  readonly length: number;
}

interface UnplacedRow {
  readonly accession: string;
  readonly row: number;
  readonly reason: string;
}

function json<T>(bytes: Buffer): T {
  return JSON.parse(bytes.toString("utf8")) as T;
}

export function digest(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function readSource(name: EditionName, manifest: Manifest, kind: FileKind) {
  const file = manifest.files[kind];
  const bytes = readBuiltFile(file.path, name);
  const hash = digest(bytes);
  if (hash !== file.sha256 || bytes.length !== file.bytes) {
    throw new Error(`${file.path} does not match the built manifest`);
  }
  return { path: file.path, hash, bytes };
}

export function readProteinEdition(name: EditionName) {
  const manifestBytes = readBuiltFile("manifest.json", name);
  const manifest = json<Manifest>(manifestBytes);
  const hash = digest(manifestBytes);
  const proteins = readSource(name, manifest, "proteins");
  const points = readSource(name, manifest, "points");
  const unplaced = readSource(name, manifest, "unplaced");
  const index = json<{ readonly format: string; readonly rows: readonly ProteinRow[] }>(
    proteins.bytes,
  );
  const rows = index.rows;
  if (
    rows.length !== manifest.row_count ||
    points.bytes.toString("ascii", 0, 4) !== "GCPT" ||
    points.bytes.readUInt16LE(4) !== 1 ||
    points.bytes.readUInt16LE(6) !== 16 ||
    points.bytes.readUInt32LE(8) !== rows.length ||
    points.bytes.length !== 16 + 9 * rows.length
  ) {
    throw new Error(`${name} is inconsistent with the points/1 format`);
  }

  return {
    name,
    manifest,
    manifestBytes,
    manifestFile: { path: `manifest.${hash}.json`, hash },
    proteins,
    points,
    unplaced,
    index,
    rows,
    unplacedRows: json<{ readonly rows: readonly UnplacedRow[] }>(unplaced.bytes).rows,
  };
}

export type ProteinEdition = ReturnType<typeof readProteinEdition>;

export function recordFrom(edition: ProteinEdition, accession: string) {
  const row = edition.rows.findIndex((protein) => protein.accession === accession);
  const protein = edition.rows[row];
  if (protein === undefined) throw new Error(`${accession} is absent from ${edition.name}`);

  // The format stores every x, then every y, each as a little-endian float32.
  const x = edition.points.bytes.readFloatLE(16 + 4 * row);
  const y = edition.points.bytes.readFloatLE(16 + 4 * edition.rows.length + 4 * row);
  const missing = edition.unplacedRows.find((entry) => entry.row === row);
  if (
    Number.isNaN(x) !== Number.isNaN(y) ||
    Number.isNaN(x) !== (missing !== undefined) ||
    (missing !== undefined && missing.accession !== accession)
  ) {
    throw new Error(`The built position and unplaced list disagree for ${accession}`);
  }

  return {
    ...protein,
    row,
    title: protein.name ?? protein.gene_symbol ?? protein.accession,
    position: missing === undefined ? { x, y } : null,
    missing,
    comparison: {
      Shorter: edition.rows.filter((entry) => entry.length < protein.length).length,
      "Same length": edition.rows.filter((entry) => entry.length === protein.length).length,
      Longer: edition.rows.filter((entry) => entry.length > protein.length).length,
    },
  };
}

export type ExpectedRecord = ReturnType<typeof recordFrom>;

export function pinnedProteinPath(edition: ProteinEdition, accession: string) {
  return `/p/${accession}?edition=${edition.name}&release=${edition.manifestFile.hash}`;
}

export function alteredLength(edition: ProteinEdition, record: ExpectedRecord) {
  const length = Math.max(...edition.rows.map((row) => row.length)) + 1;
  const rows = edition.rows.map((row) =>
    row.accession === record.accession ? { ...row, length } : row,
  );
  const bytes = Buffer.from(JSON.stringify({ ...edition.index, rows }));
  const sha256 = digest(bytes);
  const path = `proteins.${sha256.slice(0, 16)}.json`;
  const manifest = {
    ...edition.manifest,
    files: {
      ...edition.manifest.files,
      proteins: { ...edition.manifest.files.proteins, path, sha256, bytes: bytes.length },
    },
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  return {
    length,
    hash: sha256,
    path,
    files: new Map([
      [path, bytes],
      [`manifest.${digest(manifestBytes)}.json`, manifestBytes],
    ]),
    url: `/p/${record.accession}?edition=${edition.name}&release=${digest(manifestBytes)}`,
  };
}
