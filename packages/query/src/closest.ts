import { ReleaseError } from "./errors.js";
import { type Manifest, parseFile } from "./manifest.js";
import { type AtlasMap, fetchReleaseFile, type LoadOptions } from "./release.js";
import { fetchReleaseRange } from "./release-range.js";

// The layout is specified in docs/formats/closest-1.md.
export const CLOSEST_DIRECTORY_FORMAT = "closest-directory/1";
export const CLOSEST_PACK_FORMAT = "closest-pack/1";
const COUNT = 10;
const RECORD_BYTES = COUNT * 6;
const BLOCK = 256;
const SCALE = 10_000;
const NO_PROTEIN = 0xffffffff;

export interface CloseProtein {
  /** The close protein's row in the release. */
  readonly row: number;
  /** Cosine similarity of the two whole vectors, to four decimals. Predicted. */
  readonly similarity: number;
}

export interface ClosestProteins {
  /** Up to ten, the most similar first; empty for a protein without a vector. */
  readonly proteins: readonly CloseProtein[];
  /** How the similarity was computed, in the edition's own words. */
  readonly method: string;
}

function invalid(detail: string): never {
  throw new ReleaseError("closest_invalid", detail);
}

function parseDirectory(value: unknown, rowCount: number): { blocks: string[]; method: string } {
  if (typeof value !== "object" || value === null) invalid("the directory is not an object");
  const directory = value as Record<string, unknown>;
  const { blocks, method } = directory;
  if (
    directory.format !== CLOSEST_DIRECTORY_FORMAT ||
    directory.kind !== "predicted" ||
    directory.count !== COUNT ||
    directory.rows_per_block !== BLOCK ||
    directory.similarity_scale !== SCALE
  )
    invalid("the directory describes another layout");
  if (typeof method !== "string" || method.trim() === "") invalid("the method is not given");
  if (
    !Array.isArray(blocks) ||
    blocks.length !== Math.ceil(rowCount / BLOCK) ||
    !blocks.every((sha256) => typeof sha256 === "string" && /^[0-9a-f]{64}$/.test(sha256))
  )
    invalid("the directory does not cover every protein");
  return { blocks, method };
}

/** One protein's record. `offset` is where it starts in `block`. */
export function parseClosest(
  block: ArrayBuffer,
  offset: number,
  row: number,
  rowCount: number,
): CloseProtein[] {
  if (offset < 0 || offset + RECORD_BYTES > block.byteLength) invalid("the record is cut short");
  const view = new DataView(block, offset, RECORD_BYTES);
  const proteins: CloseProtein[] = [];
  const seen = new Set([row]);
  let before = SCALE;
  let ended = false;
  for (let i = 0; i < COUNT; i++) {
    const other = view.getUint32(4 * i, true);
    const similarity = view.getInt16(4 * COUNT + 2 * i, true);
    if (other === NO_PROTEIN) {
      if (similarity !== 0) invalid("an empty place has a similarity");
      ended = true;
      continue;
    }
    if (ended) invalid("a protein follows an empty place");
    if (other >= rowCount || seen.has(other)) invalid(`row ${row} lists an impossible protein`);
    if (similarity > before || similarity < -SCALE) invalid(`row ${row} is not in order`);
    seen.add(other);
    before = similarity;
    proteins.push({ row: other, similarity: similarity / SCALE });
  }
  return proteins;
}

/**
 * The proteins whose whole vectors are most like one protein's. Reads the short
 * directory and the 15 KB around that protein. Null for an edition published
 * before the file was.
 */
export async function loadClosest(
  map: Pick<AtlasMap, "folder"> & { readonly manifest: Manifest },
  row: number,
  options: LoadOptions = {},
): Promise<ClosestProteins | null> {
  const { folder, manifest } = map;
  const { directory: directoryEntry, pack: packEntry } = manifest.closestFiles ?? {};
  if (directoryEntry === undefined && packEntry === undefined) return null;
  const { rowCount } = manifest;
  if (!Number.isInteger(row) || row < 0 || row >= rowCount) invalid(`there is no row ${row}`);
  const file = parseFile(directoryEntry, "files.closest", CLOSEST_DIRECTORY_FORMAT);
  const pack = parseFile(packEntry, "files.closest-pack", CLOSEST_PACK_FORMAT);
  if (pack.bytes !== rowCount * RECORD_BYTES) invalid("the file is not one record per protein");
  const data = await fetchReleaseFile(folder, file, options);
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    invalid(`${file.path} is not UTF-8 JSON`);
  }
  const { blocks, method } = parseDirectory(document, rowCount);
  const index = Math.floor(row / BLOCK);
  const first = index * BLOCK;
  const block = await fetchReleaseRange(
    folder,
    pack,
    {
      offset: first * RECORD_BYTES,
      bytes: (Math.min(rowCount, first + BLOCK) - first) * RECORD_BYTES,
      // parseDirectory checked that there is a digest for every block.
      sha256: blocks[index] as string,
    },
    options,
    "closest proteins",
  );
  return {
    proteins: parseClosest(block, (row - first) * RECORD_BYTES, row, rowCount),
    method,
  };
}
