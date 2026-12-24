import { ReleaseError } from "./errors.js";
import { type Manifest, parseFile } from "./manifest.js";
import { type LoadOptions, sha256Hex } from "./release.js";
import { fetchReleaseRange, readExactBody } from "./release-range.js";

const BLOCK = 256;
const MAX_RECORD_BYTES = 16 * 1024 * 1024;
function invalid(reason: string): never {
  throw new ReleaseError("inconsistent", reason);
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalid("Invalid annotation row");
  return value as Record<string, unknown>;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) invalid("Missing annotation list");
  return value;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) invalid("Missing annotation text");
  return value;
}
const nullable = (value: unknown) => (value == null ? null : text(value));
function integer(value: unknown, min = 0): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min)
    invalid("Invalid annotation number");
  return value;
}
function evidence(raw: unknown, codes: Record<string, unknown>) {
  return array(raw).map((value) => {
    const row = object(value);
    const code = text(row.code);
    if (!/^ECO:\d{7}$/.test(code)) invalid("Invalid ECO identifier");
    return { code, label: text(codes[code]), source: nullable(row.source) };
  });
}
function position(number: unknown, status: unknown) {
  const qualifier = text(status);
  if (!["certain", "uncertain", "unknown", "less than", "greater than"].includes(qualifier))
    invalid("Unknown UniProt position qualifier");
  return { value: number == null ? null : integer(number, 1), qualifier };
}

export function parseCuratedRecord(
  raw: unknown,
  accession: string,
  codes: Record<string, unknown>,
) {
  const doc = object(raw);
  if (doc.format !== "curated-record/1" || doc.accession !== accession)
    invalid("Wrong annotation record");
  return {
    accession,
    version: integer(doc.entry_version, 1),
    comments: array(doc.comments).map((v) => {
      const r = object(v);
      if (r.type !== "function" && r.type !== "subcellular location" && r.type !== "disease")
        invalid("Unexpected comment type");
      return {
        type: text(r.type),
        ordinal: integer(r.ordinal),
        textIndex: integer(r.text_index),
        part: text(r.part),
        molecule: nullable(r.molecule),
        text: text(r.text),
        evidence: evidence(r.evidence, codes),
      };
    }),
    locations: array(doc.subcellular_locations).map((v) => {
      const r = object(v);
      return {
        molecule: nullable(r.molecule),
        ordinal: integer(r.ordinal),
        group: integer(r.group),
        locations: array(r.locations).map(text),
        topologies: array(r.topologies).map(text),
        orientations: array(r.orientations).map(text),
        evidence: evidence(r.evidence, codes),
      };
    }),
    diseases: array(doc.diseases).map((v) => {
      const r = object(v);
      return {
        ordinal: integer(r.ordinal),
        id: nullable(r.disease_id),
        name: nullable(r.name),
        acronym: nullable(r.acronym),
        description: nullable(r.description),
        mim: nullable(r.mim_id),
        note: nullable(r.note),
        evidence: evidence(r.evidence, codes),
      };
    }),
    keywords: array(doc.keywords).map((v) => {
      const r = object(v);
      return {
        id: text(r.keyword_id),
        name: text(r.keyword),
        evidence: evidence(r.evidence, codes),
      };
    }),
    features: array(doc.features).map((v) => {
      const r = object(v);
      return {
        ordinal: integer(r.ordinal),
        type: text(r.type),
        id: nullable(r.feature_id),
        description: nullable(r.description),
        begin: position(r.begin, r.begin_status),
        end: position(r.end, r.end_status),
        sequence: nullable(r.location_sequence),
        original: nullable(r.original),
        variation: array(r.variation).map(text),
        ligand: nullable(r.ligand_name),
        ligandId: nullable(r.ligand_id),
        ligandLabel: nullable(r.ligand_label),
        ligandNote: nullable(r.ligand_note),
        ligandPart: nullable(r.ligand_part_name),
        ligandPartId: nullable(r.ligand_part_id),
        evidence: evidence(r.evidence, codes),
      };
    }),
  };
}

export type CuratedRecord = ReturnType<typeof parseCuratedRecord>;
function decode(data: ArrayBuffer): unknown {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
}

export async function loadCuratedRecord(
  folder: URL,
  manifest: Manifest,
  row: number,
  accession: string,
  options: LoadOptions = {},
): Promise<CuratedRecord | null> {
  const files = manifest.curatedFiles ?? {};
  if (!Object.keys(files).length) return null;
  if (!manifest.sources.some((s) => s.id === "uniprot")) invalid("Missing annotation source");
  const block = Math.floor(integer(row) / BLOCK);
  const first = block * BLOCK;
  const indexKey = "curated";
  const index = parseFile(files[indexKey], indexKey, "curated-directory/1");
  if (
    row >= manifest.rowCount ||
    index.bytes > 64 * 1024 ||
    index.path !== `${indexKey}.${index.sha256.slice(0, 16)}.json`
  )
    invalid("Invalid annotation files");
  const response = await (options.fetch ?? globalThis.fetch)(
    new URL(index.path, folder),
    options.signal ? { signal: options.signal } : {},
  );
  if (!response.ok) invalid("Annotation index unavailable");
  const bytes = await readExactBody(response, index.bytes);
  if ((await sha256Hex(bytes)) !== index.sha256) invalid("Annotation index digest mismatch");
  const directory = object(decode(bytes));
  const blocks = array(directory.blocks);
  if (directory.format !== index.format || blocks.length !== Math.ceil(manifest.rowCount / BLOCK))
    invalid("Invalid annotation directory");
  const prefix = array(blocks[block]);
  const packKey = `annotations-${integer(prefix[0])}`;
  const pack = parseFile(files[packKey], packKey, "curated-pack/1");
  if (pack.path !== `${packKey}.${pack.sha256.slice(0, 16)}.bin` || pack.bytes > 96 * 1024 * 1024)
    invalid("Invalid annotation pack");
  const headerOffset = integer(prefix[1]);
  const headerBytes = integer(prefix[2], 1);
  const headerHash = text(prefix[3]);
  if (
    headerBytes > 64 * 1024 ||
    headerOffset > pack.bytes - headerBytes ||
    !/^[0-9a-f]{64}$/.test(headerHash)
  )
    invalid("Invalid annotation index extent");
  const header = await fetchReleaseRange(
    folder,
    pack,
    { offset: headerOffset, bytes: headerBytes, sha256: headerHash },
    options,
  );
  const doc = object(decode(header));
  const rows = array(doc.rows);
  if (
    doc.format !== "curated-index/1" ||
    doc.first_row !== first ||
    rows.length !== Math.min(BLOCK, manifest.rowCount - first)
  )
    invalid("Annotation index disagrees with edition");
  const entry = array(rows[row - first]);
  const offset = headerOffset + headerBytes + integer(entry[1]);
  const size = integer(entry[2], 1);
  const sha256 = text(entry[3]);
  const rawSize = integer(entry[4], 1);
  if (
    entry[0] !== accession ||
    size > MAX_RECORD_BYTES ||
    rawSize > MAX_RECORD_BYTES ||
    offset > pack.bytes - size ||
    !/^[0-9a-f]{64}$/.test(sha256)
  )
    invalid("Invalid annotation record extent or identity");
  const data = await fetchReleaseRange(folder, pack, { offset, bytes: size, sha256 }, options);
  const inflated = new Response(
    new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")),
  );
  const raw = await readExactBody(inflated, rawSize);
  return parseCuratedRecord(decode(raw), accession, object(directory.evidence));
}
