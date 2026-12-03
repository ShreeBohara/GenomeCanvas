import { isUniProtAccession, type UniProtAccession } from "@genomecanvas/protocol";
import { ReleaseError } from "./errors.js";
import { INDEX_FORMAT, type Manifest } from "./manifest.js";

/** One row of `protein-index/1`. Row i is the same protein as row i of the points. */
export interface ProteinRecord {
  readonly accession: UniProtAccession;
  /** UniProt's gene symbol; null when UniProt records none. */
  readonly geneSymbol: string | null;
  /** UniProt's recommended name; null when UniProt records none. */
  readonly name: string | null;
  /** An index into the manifest's categories, matching the points file. */
  readonly category: number;
  /** UniProt's annotation score, 1 to 5: how much is recorded, not how true it is. */
  readonly annotationScore: number | null;
  /** Residues in the canonical sequence. */
  readonly length: number;
  /** The protein's group; null exactly when it has no position. */
  readonly group: number | null;
}

type Json = Record<string, unknown>;

function invalid(detail: string): never {
  throw new ReleaseError("index_invalid", detail);
}

function textOrNull(value: unknown, field: string): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.trim() === "") invalid(`${field} is blank`);
  return value;
}

function wholeNumber(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    invalid(`${field} is not a whole number from ${min} to ${max}`);
  }
  return value;
}

/**
 * Check a parsed protein index against its manifest, row by row. Rows must be
 * in strictly increasing accession order, the one row order every per-protein
 * file of the release shares.
 */
export function parseProteinIndex(value: unknown, manifest: Manifest): ProteinRecord[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalid("the index is not a JSON object");
  }
  const document = value as Json;
  if (document.format !== INDEX_FORMAT) invalid(`format is not ${INDEX_FORMAT}`);
  const rows = document.rows;
  if (!Array.isArray(rows)) invalid("rows is not a list");
  if (rows.length !== manifest.rowCount) {
    invalid(`${rows.length} rows; the manifest says ${manifest.rowCount}`);
  }

  const categoryIndex = new Map(manifest.categories.map((c, i) => [c.id, i]));
  let previous = "";
  return rows.map((row: unknown, i): ProteinRecord => {
    if (typeof row !== "object" || row === null || Array.isArray(row)) {
      invalid(`row ${i} is not an object`);
    }
    const r = row as Json;
    const accession = r.accession;
    if (typeof accession !== "string" || !isUniProtAccession(accession)) {
      invalid(`row ${i} has no valid accession`);
    }
    // Accessions are ASCII, so comparing UTF-16 code units is byte order.
    if (i > 0 && !(accession > previous)) {
      invalid(`row ${i} (${accession}) does not follow ${previous} in accession order`);
    }
    previous = accession;
    const categoryId = r.category;
    const category = typeof categoryId === "string" ? categoryIndex.get(categoryId) : undefined;
    if (category === undefined) invalid(`row ${i} has a category the manifest does not list`);
    return {
      accession,
      geneSymbol: textOrNull(r.gene_symbol, `row ${i} gene_symbol`),
      name: textOrNull(r.name, `row ${i} name`),
      category,
      annotationScore:
        r.annotation_score === null
          ? null
          : wholeNumber(r.annotation_score, `row ${i} annotation_score`, 1, 5),
      length: wholeNumber(r.length, `row ${i} length`, 1, Number.MAX_SAFE_INTEGER),
      group:
        r.group === null
          ? null
          : wholeNumber(r.group, `row ${i} group`, 0, Number.MAX_SAFE_INTEGER),
    };
  });
}
