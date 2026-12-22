import {
  archivedManifestName,
  isUniProtAccession,
  MANIFEST_FILE,
  type UniProtAccession,
} from "@genomecanvas/protocol";
import { ReleaseError, type ReleaseErrorCode } from "./errors.js";
import { type Group, type GroupPlace, parseGroups } from "./groups.js";
import { type Manifest, parseManifest, type ReleaseFile } from "./manifest.js";
import { decodePoints, isPlaced, type Points } from "./points.js";
import { type ProteinRecord, parseProteinIndex } from "./proteins.js";
import { readReleaseTransfer, releaseTransferUrl } from "./release-transport.js";
import { parseUnplaced, type UnplacedProtein } from "./unplaced.js";

/** The first stage: all a first paint of the map needs. No names. */
export interface AtlasMap {
  readonly folder: URL;
  readonly manifest: Manifest & {
    readonly sha256: string;
    readonly fileName: string;
    readonly snapshot?: Blob;
  };
  readonly points: Points;
}

/** The second stage: names, groups and the unplaced list, checked against the map. */
export interface ReleaseDetails {
  readonly proteins: readonly ProteinRecord[];
  readonly groups: readonly Group[];
  readonly groupByNumber: ReadonlyMap<number, Group>;
  readonly unplaced: readonly UnplacedProtein[];
  readonly unplacedByRow: ReadonlyMap<number, UnplacedProtein>;
  readonly rowOf: ReadonlyMap<UniProtAccession, number>;
}

export interface Release extends AtlasMap {
  readonly details: ReleaseDetails;
}

export interface LoadOptions {
  /** A reviewed step may read only the manifest with these exact bytes. */
  readonly manifestPin?: string;
  /** An explicitly configured local mirror may still carry the reviewed bytes. */
  readonly alternateFolder?: URL;
  readonly fetch?: typeof fetch;
  readonly signal?: AbortSignal;
}

/** A release folder's address must end in a slash, or relative file names resolve beside it. */
export function releaseFolder(baseUrl: string | URL): URL {
  const url = new URL(baseUrl);
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}

async function get(
  url: URL,
  options: LoadOptions,
  unreachable: "manifest_unreachable" | "file_unreachable",
  allowMissing = false,
): Promise<Response> {
  const fetcher = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await fetcher(url, options.signal ? { signal: options.signal } : {});
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ReleaseError(unreachable, `${url.pathname}: ${String(error)}`);
  }
  if (allowMissing && response.status === 404) return response;
  if (!response.ok) throw new ReleaseError(unreachable, `${url.pathname}: HTTP ${response.status}`);
  return response;
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Fetch one file the manifest names and check its length and hash before anything reads it. */
export async function fetchReleaseFile(
  folder: URL,
  file: ReleaseFile,
  options: LoadOptions = {},
): Promise<ArrayBuffer> {
  const response = await get(releaseTransferUrl(folder, file), options, "file_unreachable");
  let data: ArrayBuffer;
  try {
    data = await readReleaseTransfer(response, file);
  } catch (error) {
    if (error instanceof ReleaseError || options.signal?.aborted) throw error;
    throw new ReleaseError("file_unreachable", `${file.path}: ${String(error)}`);
  }
  if (data.byteLength !== file.bytes) {
    throw new ReleaseError(
      "length_mismatch",
      `${file.path}: ${data.byteLength} bytes; the manifest says ${file.bytes}`,
    );
  }
  if ((await sha256Hex(data)) !== file.sha256) {
    throw new ReleaseError(
      "hash_mismatch",
      `${file.path}: content does not match the manifest's hash`,
    );
  }
  return data;
}

export async function fetchManifest(
  folder: URL,
  options: LoadOptions = {},
): Promise<AtlasMap["manifest"]> {
  const pin = options.manifestPin;
  let fileName = pin === undefined ? MANIFEST_FILE : archivedManifestName(pin);
  let response = await get(
    new URL(fileName, folder),
    options,
    "manifest_unreachable",
    pin !== undefined,
  );
  if (response.status === 404) {
    // A folder published before manifest retention may still hold the exact edition.
    fileName = MANIFEST_FILE;
    response = await get(new URL(fileName, folder), options, "manifest_unreachable", true);
    if (response.status === 404)
      throw new ReleaseError(
        "edition_not_retained",
        "No manifest is available for the requested edition",
      );
  }
  let bytes: ArrayBuffer;
  try {
    bytes = await response.arrayBuffer();
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ReleaseError("manifest_unreachable", `manifest.json: ${String(error)}`);
  }
  const sha256 = await sha256Hex(bytes);
  if (pin !== undefined && sha256 !== pin) {
    throw new ReleaseError(
      fileName === MANIFEST_FILE ? "edition_not_retained" : "manifest_mismatch",
      `${fileName} does not match the requested edition`,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new ReleaseError("manifest_invalid", "manifest.json is not JSON");
  }
  return {
    ...parseManifest(json),
    sha256,
    fileName,
    ...(pin !== undefined && fileName === MANIFEST_FILE
      ? { snapshot: new Blob([bytes], { type: "application/json" }) }
      : {}),
  };
}

function decodeJson(data: ArrayBuffer, file: ReleaseFile, code: ReleaseErrorCode): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    throw new ReleaseError(code, `${file.path} is not UTF-8 JSON`);
  }
}

/** Resolve the pinned edition, including copies retained under a configured mirror. */
export async function fetchEditionManifest(
  baseUrl: string | URL,
  options: LoadOptions = {},
): Promise<Pick<AtlasMap, "folder" | "manifest">> {
  let folder = releaseFolder(baseUrl);
  let manifest: AtlasMap["manifest"];
  try {
    manifest = await fetchManifest(folder, options);
  } catch (error) {
    // Only an absent archive and a missing or superseded alias allow trying the configured mirror.
    if (
      !(
        error instanceof ReleaseError &&
        error.code === "edition_not_retained" &&
        options.alternateFolder
      )
    )
      throw error;
    folder = releaseFolder(options.alternateFolder);
    manifest = await fetchManifest(folder, options);
  }
  return { folder, manifest };
}

/** Stage one: the manifest and the points. */
export async function loadMap(baseUrl: string | URL, options: LoadOptions = {}): Promise<AtlasMap> {
  const { folder, manifest } = await fetchEditionManifest(baseUrl, options);
  const data = await fetchReleaseFile(folder, manifest.files.points, options);
  const points = decodePoints(data, {
    rowCount: manifest.rowCount,
    placedCount: manifest.placedCount,
    categoryCount: manifest.categories.length,
  });
  return { folder, manifest, points };
}

function inconsistent(detail: string): never {
  throw new ReleaseError("inconsistent", detail);
}

/**
 * Check the second stage's files against the map and each other, and refuse the
 * release if they disagree. Pure, so every rule is tested without a network.
 */
export function checkDetails(
  map: { readonly manifest: Manifest; readonly points: Points },
  proteins: readonly ProteinRecord[],
  groups: readonly Group[],
  unplaced: readonly UnplacedProtein[],
): ReleaseDetails {
  const { manifest, points } = map;
  if (proteins.length !== points.count) {
    inconsistent(`the index has ${proteins.length} rows and the points ${points.count}`);
  }
  const unplacedCount = manifest.rowCount - manifest.placedCount;
  if (unplaced.length !== unplacedCount) {
    inconsistent(
      `${unplaced.length} proteins are listed as not placed; ${unplacedCount} have no position`,
    );
  }

  const rowOf = new Map<UniProtAccession, number>();
  proteins.forEach((p, i) => {
    rowOf.set(p.accession, i);
  });

  const unplacedByRow = new Map<number, UnplacedProtein>();
  for (const entry of unplaced) {
    if (entry.row >= points.count)
      inconsistent(`the unplaced list names row ${entry.row}, past the end`);
    if (isPlaced(points, entry.row)) {
      inconsistent(`the unplaced list names row ${entry.row}, which has a position`);
    }
    if (proteins[entry.row]?.accession !== entry.accession) {
      inconsistent(
        `the unplaced list says row ${entry.row} is ${entry.accession}; the index disagrees`,
      );
    }
    for (const other of entry.sameGenePlaced) {
      const row = rowOf.get(other);
      if (row === undefined || !isPlaced(points, row)) {
        inconsistent(`${entry.accession}'s same-gene protein ${other} is not a placed protein`);
      }
    }
    unplacedByRow.set(entry.row, entry);
  }

  const groupByNumber = new Map(groups.map((g) => [g.group, g]));
  const members = new Map<number, number>();
  proteins.forEach((p, i) => {
    const placed = isPlaced(points, i);
    if ((p.group === null) === placed) {
      inconsistent(
        placed ? `row ${i} has a position and no group` : `row ${i} has a group and no position`,
      );
    }
    if (p.category !== points.category[i]) {
      inconsistent(`row ${i}: the index and the points disagree on its colour class`);
    }
    if (p.group !== null) {
      if (!groupByNumber.has(p.group))
        inconsistent(`row ${i} is in group ${p.group}, which is not listed`);
      members.set(p.group, (members.get(p.group) ?? 0) + 1);
    }
  });
  for (const g of groups) {
    const counted = members.get(g.group) ?? 0;
    if (counted !== g.size) {
      inconsistent(
        `group ${g.group} says it has ${g.size} members; the index puts ${counted} in it`,
      );
    }
    if (g.place !== null) checkPlace(g, g.place, points, proteins, rowOf);
  }
  return { proteins, groups, groupByNumber, unplaced, unplacedByRow, rowOf };
}

/** A name must stand on a protein of its own group, exactly where the map draws that protein. */
function checkPlace(
  group: Group,
  place: GroupPlace,
  points: Points,
  proteins: readonly ProteinRecord[],
  rowOf: ReadonlyMap<string, number>,
): void {
  const row = rowOf.get(place.accession);
  if (row === undefined || proteins[row]?.group !== group.group) {
    inconsistent(`group ${group.group}'s name stands on ${place.accession}, which is not in it`);
  }
  // The map holds single precision; the document may write the same value with more digits.
  const [x, y] = group.point;
  if (Math.fround(x) !== points.x[row] || Math.fround(y) !== points.y[row]) {
    inconsistent(`group ${group.group}'s name does not stand where ${place.accession} is drawn`);
  }
}

/** The row of a protein named by any string, checked to be an accession first; undefined if absent. */
export function rowOfAccession(
  details: Pick<ReleaseDetails, "rowOf">,
  accession: string,
): number | undefined {
  return isUniProtAccession(accession) ? details.rowOf.get(accession) : undefined;
}

/** Verify and parse the identity evidence without loading the map or group annotations. */
export async function loadProteinIndex(
  folder: URL,
  manifest: Manifest,
  options: LoadOptions = {},
): Promise<readonly ProteinRecord[]> {
  const file = manifest.files.proteins;
  const data = await fetchReleaseFile(folder, file, options);
  return parseProteinIndex(decodeJson(data, file, "index_invalid"), manifest);
}

/** Stage two: the index of names, the groups and the unplaced list, checked against the map. */
export async function loadDetails(
  map: AtlasMap,
  options: LoadOptions = {},
): Promise<ReleaseDetails> {
  const { folder, manifest } = map;
  const { groups: groupsFile, unplaced: unplacedFile } = manifest.files;
  const [proteins, groupsData, unplacedData] = await Promise.all([
    loadProteinIndex(folder, manifest, options),
    fetchReleaseFile(folder, groupsFile, options),
    fetchReleaseFile(folder, unplacedFile, options),
  ]);
  const groups = parseGroups(
    decodeJson(groupsData, groupsFile, "groups_invalid"),
    groupsFile.format,
  );
  const unplaced = parseUnplaced(decodeJson(unplacedData, unplacedFile, "unplaced_invalid"));
  return checkDetails(map, proteins, groups, unplaced);
}

/** Both stages, for tools and tests. The app loads them one after the other. */
export async function loadRelease(
  baseUrl: string | URL,
  options: LoadOptions = {},
): Promise<Release> {
  const map = await loadMap(baseUrl, options);
  return { ...map, details: await loadDetails(map, options) };
}
