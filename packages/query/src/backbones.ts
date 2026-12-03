import { isContentHashed } from "@genomecanvas/protocol";
import { ReleaseError } from "./errors.js";
import { type Manifest, parseFile, type ReleaseFile, type Source } from "./manifest.js";
import type { ProteinRecord } from "./proteins.js";
import { fetchReleaseFile, type LoadOptions, sha256Hex } from "./release.js";

const BLOCK = 256;
const STRIDE = 14;

export interface BackboneModel {
  fragment: number;
  start: number;
  end: number;
  sequenceMatch: boolean;
  sequenceNote: string;
  mean: number;
  confidence: readonly number[];
  secondary: readonly number[];
  offset: number;
  bytes: number;
  sha256: string;
}

export type StructureRecord =
  | { status: "historic" }
  | { status: "missing"; reason: string; source: Source }
  | {
      status: "single" | "fragments";
      models: readonly BackboneModel[];
      pack: ReleaseFile;
      source: Source;
    };

function invalid(detail: string): never {
  throw new ReleaseError("inconsistent", detail);
}

function object(input: unknown): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    invalid("Expected a structure record");
  return input as Record<string, unknown>;
}

function text(input: unknown): string {
  if (typeof input !== "string" || !input.trim()) invalid("Missing structure description");
  return input;
}

function uint(input: unknown, min = 0): number {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || input < min)
    invalid("Invalid structure index integer");
  return input;
}

function counts(input: unknown, bands: number, residues: number): number[] {
  if (!Array.isArray(input) || input.length !== bands) invalid("Wrong number of structure counts");
  const values = input.map((value: unknown) => uint(value));
  if (values.reduce((sum, value) => sum + value, 0) !== residues)
    invalid("Counts disagree with residue range");
  return values;
}

function modelFrom(item: unknown, pack: ReleaseFile, protein: ProteinRecord): BackboneModel {
  const raw = object(item);
  const start = uint(raw.start, 1);
  const end = uint(raw.end, start);
  const residues = end - start + 1;
  const bytes = uint(raw.bytes, 1);
  const offset = uint(raw.offset);
  const sha256 = text(raw.sha256);
  const mean = raw.mean_plddt;
  if (
    bytes !== residues * STRIDE ||
    offset % STRIDE !== 0 ||
    offset > pack.bytes - bytes ||
    !/^[0-9a-f]{64}$/.test(sha256) ||
    typeof mean !== "number" ||
    !Number.isFinite(mean) ||
    mean < 0 ||
    mean > 100 ||
    typeof raw.sequence_match !== "boolean" ||
    (raw.sequence_match && end > protein.length)
  )
    invalid("Invalid backbone model extent or confidence");
  return {
    fragment: uint(raw.fragment, 1),
    start,
    end,
    offset,
    bytes,
    sha256,
    mean,
    sequenceMatch: raw.sequence_match,
    sequenceNote: text(raw.sequence_note),
    confidence: counts(raw.confidence_counts, 4, residues),
    secondary: counts(raw.secondary_counts, 3, residues),
  };
}

function descriptor(raw: unknown, key: string, format: string): ReleaseFile {
  const file = parseFile(raw, key, format);
  if (
    !file.path.endsWith(format === "backbones/1" ? ".bin" : ".json") ||
    !isContentHashed(file.path) ||
    file.path.split(".").at(-2) !== file.sha256.slice(0, 16)
  )
    invalid("Structure filename does not identify its bytes");
  return file;
}

/** The protein row comes from the pinned index, never from a query string. */
export async function loadStructureRecord(
  folder: URL,
  manifest: Manifest,
  row: number,
  protein: ProteinRecord,
  options: LoadOptions = {},
): Promise<StructureRecord> {
  const files = manifest.structureFiles ?? {};
  const source = manifest.sources.find((candidate) => candidate.id === "alphafold-db");
  if (Object.keys(files).length === 0 && !source) return { status: "historic" };
  if (!source) invalid("Missing model provenance");
  const block = Math.floor(uint(row) / BLOCK);
  const first = block * BLOCK;
  const pack = descriptor(files.backbones, "backbones", "backbones/1");
  const file = descriptor(files[`structure-${block}`], "structure index", "structure-index/1");
  const data = await fetchReleaseFile(folder, file, options);
  const doc = object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data)));
  if (
    doc.format !== file.format ||
    doc.first_row !== first ||
    !Array.isArray(doc.rows) ||
    doc.rows.length !== Math.min(BLOCK, manifest.rowCount - first)
  )
    invalid("Structure block disagrees with release rows");
  const record = object(doc.rows[row - first]);
  if (record.accession !== protein.accession || !Array.isArray(record.models))
    invalid("Structure belongs to a different protein");
  if (record.status === "missing" && record.models.length === 0)
    return { status: "missing", reason: text(record.reason), source };
  const status = record.status;
  if (
    (status !== "single" && status !== "fragments") ||
    record.reason !== null ||
    record.models.length < 1 ||
    (status === "single" && record.models.length !== 1) ||
    (status === "fragments" && record.models.length < 2)
  )
    invalid("Inconsistent structure status");
  const models = record.models.map((model: unknown) => modelFrom(model, pack, protein));
  for (const [i, model] of models.entries()) {
    const prev = models[i - 1];
    if (
      model.fragment !== i + 1 ||
      (i === 0 && model.start !== 1) ||
      (status === "single" && model.sequenceMatch && model.end !== protein.length)
    )
      invalid("Model sequence extent disagrees with the protein or piece number");
    if (
      prev &&
      (prev.end >= model.end ||
        prev.start >= model.start ||
        prev.offset + prev.bytes > model.offset)
    )
      invalid("Repeated or unordered pieces");
  }
  return { status, source, pack, models };
}

export interface BackboneResidue {
  x: number;
  y: number;
  z: number;
  score: number;
}

/** Bands are computed from the deposited hundredths before any display rounding. */
export function confidenceBand(score: number): 0 | 1 | 2 | 3 {
  return score > 90 ? 0 : score >= 70 ? 1 : score >= 50 ? 2 : 3;
}

async function readRange(response: Response, size: number): Promise<ArrayBuffer> {
  if (!response.body) invalid("Empty range response");
  const reader = response.body.getReader();
  const result = new Uint8Array(size);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > size - offset) {
        void reader.cancel().catch(() => {});
        invalid("Range body exceeds the promised size");
      }
      result.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== size) invalid("Incomplete range");
  return result.buffer;
}

export async function loadBackbone(
  folder: URL,
  pack: ReleaseFile,
  model: BackboneModel,
  options: LoadOptions = {},
): Promise<BackboneResidue[]> {
  const range = `${model.offset}-${model.offset + model.bytes - 1}`;
  const response = await (options.fetch ?? globalThis.fetch)(new URL(pack.path, folder), {
    headers: { Range: `bytes=${range}` },
    ...(options.signal ? { signal: options.signal } : {}),
  });
  const length = response.headers.get("Content-Length");
  const encoding = response.headers.get("Content-Encoding");
  if (
    response.status !== 206 ||
    response.headers.get("Content-Range") !== `bytes ${range}/${pack.bytes}` ||
    (length !== null && length !== String(model.bytes)) ||
    (encoding !== null && encoding !== "identity")
  ) {
    // In particular, cancel a 200 response before reading any of the full proteome pack.
    void response.body?.cancel().catch(() => {});
    invalid("Server did not return the requested backbone range");
  }
  const data = await readRange(response, model.bytes);
  if ((await sha256Hex(data)) !== model.sha256) invalid("Backbone range digest mismatch");
  const view = new DataView(data);
  const residues: BackboneResidue[] = [];
  const observed = [0, 0, 0, 0];
  let sum = 0;
  for (let at = 0; at < data.byteLength; at += STRIDE) {
    const score = view.getUint16(at + 12, true) / 100;
    if (score > 100) invalid("Invalid residue confidence");
    const band = confidenceBand(score);
    observed[band] = (observed[band] ?? 0) + 1;
    sum += score;
    residues.push({
      x: view.getInt32(at, true) / 1000,
      y: view.getInt32(at + 4, true) / 1000,
      z: view.getInt32(at + 8, true) / 1000,
      score,
    });
  }
  if (
    residues.length !== model.end - model.start + 1 ||
    observed.some((n, i) => n !== model.confidence[i]) ||
    Math.abs(sum / residues.length - model.mean) > 0.00501
  )
    invalid("Decoded confidence disagrees with the model index");
  return residues;
}
