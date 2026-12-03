import { isUniProtAccession, MANIFEST_FILE } from "@genomecanvas/protocol";
import {
  type AtlasMap,
  fetchEditionManifest,
  loadProteinIndex,
  ReleaseError,
  releaseFolder,
} from "@genomecanvas/query";
import { shortName } from "../src/format.js";
import { configuredProfile, parseProteinPin } from "../src/protein-edition.js";
import { editionAlternate, editionFolder } from "../src/trail.js";
import type { ReleaseBucket } from "./bucket.js";
import { keyForPath } from "./release.js";

export type ProteinPreview =
  | {
      status: "ready";
      name: string;
      accession: string;
      sample: boolean;
      version: string;
      sha256: string;
    }
  | { status: "unavailable"; httpStatus: 400 | 404 | 503 };

interface VerifiedNames {
  folder: string;
  sha256: string;
  names: ReadonlyMap<string, string>;
}

// Keep the latest completed read for each profile and binding.
// The Workers runtime associates streams and pending R2 reads with their originating request.
const lastIndexes = {
  sample: new WeakMap<ReleaseBucket, VerifiedNames>(),
  full: new WeakMap<ReleaseBucket, VerifiedNames>(),
};

async function namesFor(
  bucket: ReleaseBucket,
  folder: URL,
  manifest: AtlasMap["manifest"],
  fetch: typeof globalThis.fetch,
): Promise<ReadonlyMap<string, string>> {
  const lastIndex = manifest.sample ? lastIndexes.sample : lastIndexes.full;
  const cached = lastIndex.get(bucket);
  if (cached?.folder === folder.pathname && cached.sha256 === manifest.sha256) return cached.names;
  const proteins = await loadProteinIndex(folder, manifest, { fetch });
  const names = new Map<string, string>();
  for (const protein of proteins) names.set(protein.accession, protein.name ?? shortName(protein));
  lastIndex.set(bucket, { folder: folder.pathname, sha256: manifest.sha256, names });
  return names;
}

export async function readProteinPreview(
  accession: string,
  query: string,
  baseUrl: URL,
  bucket: ReleaseBucket,
): Promise<ProteinPreview> {
  const pin = parseProteinPin(query);
  if (!isUniProtAccession(accession) || pin === "invalid")
    return { status: "unavailable", httpStatus: 400 };
  const current = releaseFolder(baseUrl);
  if (
    (current.protocol !== "https:" && current.protocol !== "http:") ||
    keyForPath(current.pathname + MANIFEST_FILE) === null
  )
    return { status: "unavailable", httpStatus: 503 };
  const fetch: typeof globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const key = keyForPath(url.pathname);
    if (key === null || url.origin !== current.origin) return new Response(null, { status: 404 });
    // R2 supplies the identity bytes. The browser's transfer hint is optional.
    const object = await bucket.get(key);
    return object ? new Response(object.body) : new Response(null, { status: 404 });
  };
  const primary = editionFolder(current, pin?.edition);
  const alternate = editionAlternate(current, primary.href, pin?.edition);
  try {
    const { folder, manifest } = await fetchEditionManifest(primary, {
      fetch,
      ...(pin ? { manifestPin: pin.release } : {}),
      ...(alternate ? { alternateFolder: new URL(alternate) } : {}),
    });
    const profile = manifest.sample ? "atlas-sample" : "atlas-full";
    const expected = pin?.edition ?? configuredProfile(current);
    if (manifest.release !== profile || (expected && expected !== profile))
      return { status: "unavailable", httpStatus: 503 };
    const source = manifest.sources.find((item) => item.id === "uniprot");
    if (!source) return { status: "unavailable", httpStatus: 503 };
    const name = (await namesFor(bucket, folder, manifest, fetch)).get(accession);
    if (name === undefined) return { status: "unavailable", httpStatus: 404 };
    return {
      status: "ready",
      name,
      accession,
      sample: manifest.sample,
      version: source.version,
      sha256: manifest.sha256,
    };
  } catch (error) {
    const missing =
      pin !== undefined && error instanceof ReleaseError && error.code === "edition_not_retained";
    return { status: "unavailable", httpStatus: missing ? 404 : 503 };
  }
}
