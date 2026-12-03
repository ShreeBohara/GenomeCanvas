import { isUniProtAccession } from "@genomecanvas/protocol";
import {
  type AtlasMap,
  fetchManifest,
  loadDetails,
  type LoadOptions,
  loadMap,
  type ReleaseDetails,
  releaseFolder,
  rowOfAccession,
} from "@genomecanvas/query";
import { readSearch } from "./atlas-search.js";
import { formatCount } from "./format.js";
import { problemFor } from "./messages.js";
import { editionAlternate, editionFolder } from "./trail.js";

type Profile = "atlas-sample" | "atlas-full";
type Pin = { edition: Profile; release: string };
export type ProteinRecordResult =
  | { status: "ready"; map: AtlasMap; details: ReleaseDetails; row: number }
  | { status: "refused"; message: string };

function parsePin(query: string): Pin | "invalid" | undefined {
  const search = readSearch(query);
  const keys = Object.keys(search);
  if (keys.length === 0) return undefined;
  const { edition, release } = search;
  if (
    keys.length !== 2 ||
    (edition !== "atlas-sample" && edition !== "atlas-full") ||
    typeof release !== "string" ||
    !/^[0-9a-f]{64}$/.test(release)
  )
    return "invalid";
  return { edition, release };
}

function configuredProfile(folder: URL): Profile | undefined {
  if (/\/(?:atlas-sample|pr-[0-9]+)\/$/.test(folder.pathname)) return "atlas-sample";
  if (folder.pathname.endsWith("/atlas-full/")) return "atlas-full";
  return undefined;
}

/** A bare record starts with the current alias; from then on every read cites one digest. */
export async function readProteinRecord(
  accession: string,
  query: string,
  baseUrl: URL,
  options: Pick<LoadOptions, "signal" | "fetch"> = {},
): Promise<ProteinRecordResult> {
  if (!isUniProtAccession(accession))
    return {
      status: "refused",
      message: "This address does not contain a valid UniProt accession.",
    };
  const pin = parsePin(query);
  if (pin === "invalid")
    return {
      status: "refused",
      message: "This link does not identify a single atlas edition and release.",
    };
  const current = releaseFolder(baseUrl);
  const folder = editionFolder(current, pin?.edition);
  const alternate = editionAlternate(current, folder.href, pin?.edition);
  try {
    const manifestPin = pin?.release ?? (await fetchManifest(folder, options)).sha256;
    const map = await loadMap(folder, {
      ...options,
      manifestPin,
      ...(alternate ? { alternateFolder: new URL(alternate) } : {}),
    });
    const profile = map.manifest.sample ? "atlas-sample" : "atlas-full";
    const expected = pin?.edition ?? configuredProfile(current);
    if (map.manifest.release !== profile || (expected && profile !== expected))
      return {
        status: "refused",
        message: "The release record belongs to a different atlas edition.",
      };
    // The record attributes the canonical sequence to UniProt. The generic manifest
    // parser verifies every listed source but cannot require this particular one.
    if (!map.manifest.sources.some((source) => source.id === "uniprot"))
      return {
        status: "refused",
        message: "This edition does not cite UniProt as a source for the protein record.",
      };
    const details = await loadDetails(map, options);
    const row = rowOfAccession(details, accession);
    if (row === undefined) {
      const edition = map.manifest.sample ? "sample atlas" : "full atlas";
      return {
        status: "refused",
        message: `The ${edition} contains ${formatCount(map.manifest.rowCount)} proteins. It has no record for ${accession}.`,
      };
    }
    return { status: "ready", map, details, row };
  } catch (error) {
    if (options.signal?.aborted) throw error;
    const problem = problemFor(error);
    const message =
      problem === "edition_mismatch"
        ? "The exact release cited by this protein link could not be verified."
        : problem === "unreachable"
          ? "The files for this protein record could not be reached. Check your connection and try again."
          : "The files for this protein record are damaged or disagree with each other.";
    return { status: "refused", message };
  }
}
