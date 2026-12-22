import { ReleaseError } from "./errors.js";

// The release format is specified in docs/formats/atlas-release-v1.md.

export interface ReleaseFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly format: string;
}

export interface Category {
  readonly id: string;
  readonly label: string;
}

/** One data source the release was built from, as its licence asks to be credited. */
export interface Source {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly licence: string;
  readonly licenceUrl: string;
  readonly attribution: string;
}

/** What the reader is told about how the map was made and how far to trust it. */
export interface MapDescription {
  /** Always "predicted": nobody observed these positions. */
  readonly kind: "predicted";
  /** The layout method, in the release's own words. */
  readonly method: string;
  /** Measured share of each protein's ten nearest neighbours that stay among its ten nearest dots. */
  readonly neighboursKeptAt10: number;
}

export interface Manifest {
  readonly release: string;
  readonly rowCount: number;
  readonly placedCount: number;
  readonly sample: boolean;
  /** Present whenever `sample` is true: the sentence a reader must see. */
  readonly sampleNotice: string | null;
  readonly categories: readonly Category[];
  /** Sentences that must be shown wherever the map is. */
  readonly limits: readonly string[];
  readonly map: MapDescription;
  readonly sources: readonly Source[];
  /** Optional descriptors are checked on demand so the core record remains readable. */
  readonly shapeFiles?: Readonly<Record<string, unknown>>;
  readonly curatedFiles?: Readonly<Record<string, unknown>>;
  readonly structureFiles?: Readonly<Record<string, unknown>>;
  /** Absent from editions published before other names were. */
  readonly otherNamesFile?: unknown;
  /** The ten closest proteins, checked when they are read: docs/formats/closest-1.md. */
  readonly closestFiles?: { readonly directory: unknown; readonly pack: unknown };
  readonly files: {
    readonly points: ReleaseFile;
    readonly proteins: ReleaseFile;
    readonly groups: ReleaseFile;
    readonly unplaced: ReleaseFile;
  };
}

export const RELEASE_FORMAT = "release/1";
export const POINTS_FORMAT = "points/1";
export const INDEX_FORMAT = "protein-index/1";
/** The groups format this code writes; GROUPS_FORMATS lists every one it reads. */
export const GROUPS_FORMAT = "groups/2";
export const GROUPS_FORMATS = ["groups/0", "groups/1", GROUPS_FORMAT] as const;
export const UNPLACED_FORMAT = "unplaced/0";

// A file name, never a path: no separator, no "..", so a manifest cannot point
// a reader outside the release folder or at another host.
const SAFE_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
// The points file stores a class in one byte.
const MAX_CATEGORIES = 256;
const HTTPS_URL = /^https:\/\/[^\s]+$/;

type Json = Record<string, unknown>;

function invalid(detail: string): never {
  throw new ReleaseError("manifest_invalid", detail);
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function object(value: unknown, field: string): Json {
  if (!isObject(value)) invalid(`${field} is missing`);
  return value;
}

function nonEmptyString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "")
    invalid(`${field} is not a non-empty string`);
  return value;
}

function count(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    invalid(`${field} is not a non-negative integer`);
  }
  return value;
}

function share(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    invalid(`${field} is not a number from 0 to 1`);
  }
  return value;
}

export function parseFile(value: unknown, field: string, format: string | null): ReleaseFile {
  const file = object(value, field);
  const path = nonEmptyString(file.path, `${field}.path`);
  if (!SAFE_FILE_NAME.test(path) || path.includes(".."))
    invalid(`${field}.path is not a file name`);
  const sha256 = nonEmptyString(file.sha256, `${field}.sha256`);
  if (!SHA256_HEX.test(sha256)) invalid(`${field}.sha256 is not a SHA-256 in hex`);
  const actual = nonEmptyString(file.format, `${field}.format`);
  if (format !== null && actual !== format) invalid(`${field}.format is not ${format}`);
  return { path, bytes: count(file.bytes, `${field}.bytes`), sha256, format: actual };
}

/** An older edition's groups stay readable (decision record 15), so any known version passes. */
function parseGroupsFile(value: unknown): ReleaseFile {
  const file = parseFile(value, "files.groups", null);
  if (!GROUPS_FORMATS.some((f) => f === file.format)) {
    invalid(`files.groups.format is not one of ${GROUPS_FORMATS.join(", ")}`);
  }
  return file;
}

/**
 * Every file a manifest names, the ones the app does not read included (the
 * search vectors, for now). For tools that copy a whole release; the app reads
 * `parseManifest`'s four.
 */
export function listReleaseFiles(value: unknown): ReleaseFile[] {
  if (!isObject(value)) invalid("the manifest is not a JSON object");
  const files = object(value.files, "files");
  return Object.keys(files)
    .sort()
    .map((key) => parseFile(files[key], `files.${key}`, null));
}

function parseCategories(value: unknown): Category[] {
  if (!Array.isArray(value) || value.length === 0) invalid("categories is not a non-empty list");
  if (value.length > MAX_CATEGORIES) invalid(`more than ${MAX_CATEGORIES} categories`);
  const seen = new Set<string>();
  return value.map((item: unknown, i) => {
    if (!isObject(item)) invalid(`categories[${i}] is not an object`);
    const id = nonEmptyString(item.id, `categories[${i}].id`);
    if (seen.has(id)) invalid(`categories[${i}].id repeats ${id}`);
    seen.add(id);
    return { id, label: nonEmptyString(item.label, `categories[${i}].label`) };
  });
}

function parseLimits(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) invalid("limits is not a non-empty list");
  return value.map((sentence: unknown, i) => nonEmptyString(sentence, `limits[${i}]`));
}

function parseMap(value: unknown): MapDescription {
  const map = object(value, "map");
  if (map.kind !== "predicted") invalid("map.kind is not predicted");
  const layout = object(map.layout, "map.layout");
  const chosen = nonEmptyString(layout.chosen, "map.layout.chosen");
  const compared = object(layout.compared, "map.layout.compared");
  const measured = object(compared[chosen], `map.layout.compared.${chosen}`);
  return {
    kind: "predicted",
    method: nonEmptyString(layout.method, "map.layout.method"),
    neighboursKeptAt10: share(
      measured.neighbours_kept_at_10,
      `map.layout.compared.${chosen}.neighbours_kept_at_10`,
    ),
  };
}

function parseSources(value: unknown): Source[] {
  const sources = object(value, "sources");
  const ids = Object.keys(sources).sort();
  if (ids.length === 0) invalid("sources is empty");
  return ids.map((id) => {
    const source = object(sources[id], `sources.${id}`);
    const licenceUrl = nonEmptyString(source.licence_url, `sources.${id}.licence_url`);
    if (!HTTPS_URL.test(licenceUrl)) invalid(`sources.${id}.licence_url is not an https address`);
    return {
      id,
      name: nonEmptyString(source.name, `sources.${id}.name`),
      version: nonEmptyString(source.version, `sources.${id}.version`),
      licence: nonEmptyString(source.licence, `sources.${id}.licence`),
      licenceUrl,
      attribution: nonEmptyString(source.attribution, `sources.${id}.attribution`),
    };
  });
}

/** Check a parsed `manifest.json` and return it typed, or throw `manifest_invalid`. */
export function parseManifest(value: unknown): Manifest {
  if (!isObject(value)) invalid("the manifest is not a JSON object");
  if (value.format !== RELEASE_FORMAT) invalid(`format is not ${RELEASE_FORMAT}`);
  if (typeof value.sample !== "boolean") invalid("sample is not true or false");
  if (value.profile !== undefined && value.profile !== (value.sample ? "sample" : "full"))
    invalid("profile disagrees with the sample flag");
  const sampleNotice =
    value.sample || value.sample_notice !== undefined
      ? nonEmptyString(value.sample_notice, "sample_notice")
      : null;
  const rowCount = count(value.row_count, "row_count");
  const placedCount = count(value.placed_count, "placed_count");
  if (placedCount > rowCount) invalid("placed_count is more than row_count");
  const files = object(value.files, "files");

  return {
    release: nonEmptyString(value.release, "release"),
    rowCount,
    placedCount,
    sample: value.sample,
    sampleNotice,
    categories: parseCategories(value.categories),
    limits: parseLimits(value.limits),
    map: parseMap(value.map),
    sources: parseSources(value.sources),
    shapeFiles: Object.fromEntries(
      Object.entries(files).filter(([key]) => key === "shape-directory" || key === "shape-pack"),
    ),
    curatedFiles: Object.fromEntries(
      Object.entries(files).filter(([key]) => key === "curated" || key.startsWith("annotations-")),
    ),
    structureFiles: Object.fromEntries(
      Object.entries(files).filter(([key]) => key === "backbones" || key.startsWith("structure-")),
    ),
    otherNamesFile: files["other-names"],
    closestFiles: { directory: files.closest, pack: files["closest-pack"] },
    files: {
      points: parseFile(files.points, "files.points", POINTS_FORMAT),
      proteins: parseFile(files.proteins, "files.proteins", INDEX_FORMAT),
      groups: parseGroupsFile(files.groups),
      unplaced: parseFile(files.unplaced, "files.unplaced", UNPLACED_FORMAT),
    },
  };
}
