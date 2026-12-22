import {
  type AtlasMap,
  type ProteinRecord,
  type ReleaseDetails,
  rowOfAccession,
  type Source,
} from "@genomecanvas/query";

export const TRAIL_ID = "p53-titin";
export const TRAIL_QUESTION = "Why does p53 have a map position while titin has none?";
export const TRAIL_STEPS = {
  p53: {
    heading: "Why p53 has a position",
    claim:
      "UniProt supplies a numerical summary of the p53 sequence, called a ProtT5 embedding. The atlas places p53 near proteins with similar summaries. A shared function or an exact sequence match needs separate evidence.",
  },
  titin: {
    heading: "Why titin has no position",
    claim:
      "Titin’s sequence exceeds the length covered by UniProt’s ProtT5 embeddings in this release. The atlas still includes its reviewed protein record.",
  },
} as const;

type AtlasProfile = "atlas-sample" | "atlas-full";
// Append reviewed editions so publishing a new one never retires a cited digest.
const REVIEWED_EDITIONS = new Map<string, AtlasProfile>([
  ["b52f02eab45187de26627f9f6903c92f405dad59da478a2cae387bc888a8e0ac", "atlas-sample"],
  ["0db0aa8867bda9d30f7e803de4d74df51a9b8246fa2a8431ebd949cf892dabae", "atlas-full"],
  ["8934975dfcf9c337a16794a6558dd86ba278459a43381fd8539d2c4ed6a7c7f8", "atlas-sample"],
  ["b47be3bb719da170935fbe122c7b0dfb2d7018f9c83921594600092d6af30d59", "atlas-full"],
  ["37c17c619491dac001728619889f9a89d8e855bd8a153bee688b99a60095705a", "atlas-full"],
  ["73feecd173e6f1b19bbb089f8134ecd261079a71f91ab007d95520a4c780e192", "atlas-full"],
  ["c6b5094907ca0fbb8735e6a424d5b73f01e02dea4cfedb8ac3ff3da0bd240ea7", "atlas-sample"],
  ["e32a941ab555a5f47465ceb5f26c72b9d8058b2ad9bc24815e4c5822b9ef106c", "atlas-sample"],
  ["c0f0aaaa67ccc743479ec6cc8062fa52822149f7912f8d4e535f6989d8466f52", "atlas-full"],
  ["cb68061847e8c756b8f078933cb2c951bccf325243028d968cff96000441bd39", "atlas-sample"],
  ["90504dda16e704a49eabf4b95bce45f0e66c3ae08a91fe686442f35bbca1f092", "atlas-full"],
]);

const IDENTITIES = {
  p53: { accession: "P04637", name: "Cellular tumor antigen p53", symbol: "TP53" },
  titin: { accession: "Q8WZ42", name: "Titin", symbol: "TTN" },
};
export type StepId = keyof typeof IDENTITIES;

export interface TrailSearch {
  readonly focus?: string | readonly string[];
  readonly trail?: string;
  readonly step?: string;
  readonly release?: string;
}

export function trailSearch(step: StepId, release: string) {
  return { trail: TRAIL_ID, step, release };
}

/** The address can choose a reviewed edition, never an arbitrary storage path. */
export function reviewedProfile(address: TrailAddress): AtlasProfile | undefined {
  if (address.kind !== "requested") return undefined;
  return REVIEWED_EDITIONS.get(address.release);
}

/** A preview publishes the sample in its own configured folder. Canonical editions are siblings. */
export function editionFolder(current: URL, profile: AtlasProfile | undefined): URL {
  if (!profile) return current;
  if (profile === "atlas-sample" && /\/pr-[0-9]+\/$/.test(current.pathname)) return current;
  return new URL(`../${profile}/`, current);
}

/** A nonstandard, explicitly configured folder may hold a local or preview copy of this edition. */
export function editionAlternate(
  current: URL,
  primary: string,
  profile: AtlasProfile | undefined,
): string | undefined {
  if (
    !profile ||
    current.href === primary ||
    /\/(?:atlas-sample|atlas-full)\/$/.test(current.pathname)
  )
    return undefined;
  return current.href;
}

export function reviewedRelease(manifest: AtlasMap["manifest"]): boolean {
  const profile = manifest.sample ? "atlas-sample" : "atlas-full";
  return manifest.release === profile && REVIEWED_EDITIONS.get(manifest.sha256) === profile;
}

export type TrailAddress =
  | { kind: "none" }
  | { kind: "invalid" }
  | { kind: "requested"; step: StepId; release: string };

export function trailAddress(search: TrailSearch): TrailAddress {
  if (search.trail === undefined && search.step === undefined && search.release === undefined) {
    return { kind: "none" };
  }
  const { step, release } = search;
  if (
    search.trail !== TRAIL_ID ||
    (step !== "p53" && step !== "titin") ||
    typeof release !== "string" ||
    !/^[a-f0-9]{64}$/.test(release) ||
    (search.focus !== undefined && search.focus !== IDENTITIES[step].accession)
  ) {
    return { kind: "invalid" };
  }
  return { kind: "requested", step, release };
}

export interface StepEvidence {
  readonly step: StepId;
  readonly protein: ProteinRecord;
  readonly source: Source;
  readonly reason: string | null;
  readonly row: number;
}

export type TrailState =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "refused"; message: string }
  | { kind: "ready"; evidence: StepEvidence };

// This is the reviewed record this explanation cites. Render the release field
// itself only after its code, text and row agree.
const TITIN_REASON =
  "Longer than 12,000 residues. UniProt computes no embedding for sequences this long, so this protein has no place on the similarity map.";

// Which release it is follows from the reviewed digest, so an update needs no edit here.
const UNIPROT_RELEASE = /^\d{4}_\d{2}$/;

const UNVERIFIED = "The protein evidence for this step could not be verified in this edition.";

/** checkDetails already reconciles row order, finite coordinate pairs and group membership.
 * The authored explanation additionally depends on these specific fields and source. */
export function resolveTrail(
  address: TrailAddress,
  map: AtlasMap | null,
  details: ReleaseDetails | null,
): TrailState {
  if (address.kind === "none") return address;
  if (address.kind === "invalid")
    return {
      kind: "refused",
      message: "This walkthrough link is incomplete or names conflicting evidence.",
    };
  if (map === null) return { kind: "loading" };
  if (!reviewedRelease(map.manifest) || address.release !== map.manifest.sha256) {
    return {
      kind: "refused",
      message:
        "This walkthrough belongs to a different atlas release. Its evidence cannot be verified here.",
    };
  }
  if (details === null) return { kind: "loading" };
  const { step } = address;
  const expected = IDENTITIES[step];
  const row = rowOfAccession(details, expected.accession);
  if (row === undefined) return { kind: "refused", message: UNVERIFIED };
  const protein = details.proteins[row];
  const source = map.manifest.sources.find((s) => s.id === "uniprot");
  if (
    !protein ||
    protein.accession !== expected.accession ||
    protein.name !== expected.name ||
    protein.geneSymbol !== expected.symbol ||
    !Number.isSafeInteger(protein.length) ||
    protein.length <= 0 ||
    source === undefined ||
    !UNIPROT_RELEASE.test(source.version) ||
    !source.name.includes("ProtT5 embeddings") ||
    map.manifest.map.kind !== "predicted"
  ) {
    return { kind: "refused", message: UNVERIFIED };
  }
  const gap = details.unplacedByRow.get(row);
  const x = map.points.x[row];
  const y = map.points.y[row];
  if (step === "p53") {
    if (gap || !Number.isFinite(x) || !Number.isFinite(y))
      return { kind: "refused", message: UNVERIFIED };
  } else if (
    gap?.accession !== protein.accession ||
    gap.row !== row ||
    gap.reasonCode !== "longer_than_12000" ||
    !Number.isNaN(x) ||
    !Number.isNaN(y) ||
    protein.length <= 12000 ||
    gap.reason !== TITIN_REASON
  ) {
    return { kind: "refused", message: UNVERIFIED };
  }
  return { kind: "ready", evidence: { step, protein, source, reason: gap?.reason ?? null, row } };
}
