import type { ProteinRecord } from "@genomecanvas/query";

const COUNT = new Intl.NumberFormat("en");

export function formatCount(n: number): string {
  return COUNT.format(n);
}

/** A share from 0 to 1 as a whole percentage: 0.532 is "53%". */
export function formatShare(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** What to call a protein in a list: its gene symbol, or its accession when UniProt records none. */
export function shortName(protein: ProteinRecord): string {
  return protein.geneSymbol ?? protein.accession;
}
