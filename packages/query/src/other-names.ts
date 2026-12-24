import { ReleaseError } from "./errors.js";
import { type Manifest, parseFile } from "./manifest.js";
import { type AtlasMap, fetchReleaseFile, type LoadOptions } from "./release.js";

// The layout is specified in docs/formats/other-names-1.md.
export const OTHER_NAMES_FORMAT = "other-names/1";

export interface OtherNameSource {
  readonly bit: number;
  readonly id: string;
  /** What a reader sees beside a name this source gives: "HGNC alias". */
  readonly label: string;
  /**
   * What its names are for: the whole protein, or only a part of it, such as a
   * peptide it is cut into. KNG1 contains bradykinin and is not called that.
   */
  readonly of: "protein" | "part";
}

/** The names proteins, and parts of them, are known by besides symbol and recommended name. */
export interface OtherNames {
  /**
   * Per row of the release: a name, the sum of the `bit`s of the sources that
   * give it, the next name and its sum, and so on. Kept flat, as in the file,
   * because there are about 98,000 names.
   */
  readonly names: readonly (readonly (string | number)[])[];
  readonly sources: readonly OtherNameSource[];
}

function invalid(detail: string): never {
  throw new ReleaseError("other_names_invalid", detail);
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") invalid(`${field} is blank`);
  return value;
}

function parseSources(value: unknown): OtherNameSource[] {
  if (!Array.isArray(value) || value.length === 0) invalid("sources is not a non-empty list");
  return value.map((item: unknown, i) => {
    if (typeof item !== "object" || item === null) invalid(`sources[${i}] is not an object`);
    const source = item as Record<string, unknown>;
    // One bit each, in order, so that a sum names its sources in one way only.
    if (source.bit !== 2 ** i) invalid(`sources[${i}].bit is not ${2 ** i}`);
    if (source.of !== "protein" && source.of !== "part") {
      invalid(`sources[${i}].of is neither protein nor part`);
    }
    return {
      bit: 2 ** i,
      id: text(source.id, `sources[${i}].id`),
      label: text(source.label, `sources[${i}].label`),
      of: source.of,
    };
  });
}

/** Check a parsed other-names document against the number of proteins in the release. */
export function parseOtherNames(value: unknown, manifest: Pick<Manifest, "rowCount">): OtherNames {
  if (typeof value !== "object" || value === null) invalid("the document is not an object");
  const document = value as Record<string, unknown>;
  if (document.format !== OTHER_NAMES_FORMAT) invalid(`format is not ${OTHER_NAMES_FORMAT}`);
  if (document.kind !== "curated") invalid("kind is not curated");
  const sources = parseSources(document.sources);
  const all = 2 ** sources.length - 1;
  const names: unknown = document.names;
  if (!Array.isArray(names) || names.length !== manifest.rowCount) {
    invalid(`names is not a list of ${manifest.rowCount} proteins`);
  }
  names.forEach((list: unknown, row) => {
    if (!Array.isArray(list) || list.length % 2 !== 0) {
      invalid(`names[${row}] is not a list of names, each with its sources`);
    }
    for (let i = 0; i < list.length; i += 2) {
      const name: unknown = list[i];
      const given: unknown = list[i + 1];
      if (typeof name !== "string" || name.trim() === "" || name.includes("\n")) {
        invalid(`names[${row}] has a blank or broken name`);
      }
      if (typeof given !== "number" || !Number.isInteger(given) || given < 1 || given > all) {
        invalid(`names[${row}] gives ${name} without a known source`);
      }
    }
  });
  return { names, sources };
}

/**
 * Fetch and check the other names. Null for an edition published before they
 * were: its proteins are found by symbol, accession and recommended name.
 */
export async function loadOtherNames(
  map: Pick<AtlasMap, "folder" | "manifest">,
  options: LoadOptions = {},
): Promise<OtherNames | null> {
  const { folder, manifest } = map;
  if (manifest.otherNamesFile === undefined) return null;
  const file = parseFile(manifest.otherNamesFile, "files.other-names", OTHER_NAMES_FORMAT);
  const data = await fetchReleaseFile(folder, file, options);
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    invalid(`${file.path} is not UTF-8 JSON`);
  }
  return parseOtherNames(document, manifest);
}
