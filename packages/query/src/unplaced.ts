import { isUniProtAccession, type UniProtAccession } from "@genomecanvas/protocol";
import { ReleaseError } from "./errors.js";
import { UNPLACED_FORMAT } from "./manifest.js";

/** A protein with no position on the map, and why. */
export interface UnplacedProtein {
  readonly accession: UniProtAccession;
  /** Its row in every per-protein file. */
  readonly row: number;
  /** The sentence a reader sees. The release's reason code is never shown. */
  readonly reason: string;
  readonly reasonCode: string | null;
  /** Placed proteins with the same gene symbol, so the reader can go to one. */
  readonly sameGenePlaced: readonly UniProtAccession[];
}

type Json = Record<string, unknown>;

function invalid(detail: string): never {
  throw new ReleaseError("unplaced_invalid", detail);
}

function accessionOf(value: unknown, field: string): UniProtAccession {
  if (typeof value !== "string" || !isUniProtAccession(value))
    invalid(`${field} is not an accession`);
  return value;
}

/** Check a parsed `unplaced/0` document: one entry per unplaced row, in row order. */
export function parseUnplaced(value: unknown): UnplacedProtein[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalid("the unplaced list is not a JSON object");
  }
  const document = value as Json;
  if (document.format !== UNPLACED_FORMAT) invalid(`format is not ${UNPLACED_FORMAT}`);
  if (!Array.isArray(document.rows)) invalid("rows is not a list");
  let previous = -1;
  return document.rows.map((item: unknown, i): UnplacedProtein => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      invalid(`rows[${i}] is not an object`);
    }
    const r = item as Json;
    const row = r.row;
    if (typeof row !== "number" || !Number.isSafeInteger(row) || row <= previous) {
      invalid(`rows[${i}].row is not a row after ${previous}`);
    }
    previous = row;
    const reason = r.reason;
    if (typeof reason !== "string" || reason.trim() === "") invalid(`rows[${i}].reason is blank`);
    if (!Array.isArray(r.same_gene_placed)) invalid(`rows[${i}].same_gene_placed is not a list`);
    return {
      accession: accessionOf(r.accession, `rows[${i}].accession`),
      row,
      reason,
      reasonCode: typeof r.reason_code === "string" ? r.reason_code : null,
      sameGenePlaced: r.same_gene_placed.map((a: unknown, j) =>
        accessionOf(a, `rows[${i}].same_gene_placed[${j}]`),
      ),
    };
  });
}
