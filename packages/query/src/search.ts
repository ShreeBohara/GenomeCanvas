import type { ProteinRecord } from "./proteins.js";

/**
 * Find proteins by gene symbol, accession or recommended name. Deliberately
 * simple: full search over synonyms, functions and diseases is Phase 4's.
 *
 * Ranking, best first: the accession or gene symbol exactly; the whole
 * recommended name exactly ("insulin" is INS); an exact verified alias; a
 * gene symbol that starts with the query; a word of the name that starts with
 * it; the name containing it anywhere. Ties keep the release's row order,
 * so results are the same on every run.
 */
export interface ProteinSearch {
  find(query: string, limit?: number): SearchResult;
}

export interface SearchResult {
  /** Rows of the release, best first, at most `limit`. */
  readonly rows: readonly number[];
  /** Every protein that matched, before the limit. */
  readonly total: number;
}

const EXACT = 0;
const EXACT_NAME = 1;
const EXACT_ALIAS = 2;
const SYMBOL_PREFIX = 3;
const WORD_PREFIX = 4;
const CONTAINS = 5;
const NO_MATCH = 6;
const MAX_QUERY = 128;

/** Lower case with accents removed, so "Rhodopsin" and "rhodopsin" meet. */
export function normalise(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function createProteinSearch(proteins: readonly ProteinRecord[]): ProteinSearch {
  const accessions = proteins.map((p) => p.accession.toLowerCase());
  const symbols = proteins.map((p) => (p.geneSymbol === null ? "" : normalise(p.geneSymbol)));
  // A leading space lets " word" find the start of any word, the first included.
  const names = proteins.map((p) =>
    p.name === null ? "" : ` ${normalise(p.name).replace(/[^a-z0-9]+/g, " ")}`,
  );
  const rawNames = proteins.map((p) => (p.name === null ? "" : normalise(p.name)));
  // P53 is the reviewed P04637 gene synonym in the pinned UniProt 2026_04
  // XML snapshot. Match its primary symbol too so the alias applies only to that identity.
  const p53Row = proteins.findIndex((p) => p.accession === "P04637" && p.geneSymbol === "TP53");

  return {
    find(query, limit = 10) {
      const q = normalise(query).slice(0, MAX_QUERY);
      if (q === "") return { rows: [], total: 0 };
      const word = ` ${q.replace(/[^a-z0-9]+/g, " ").trim()}`;
      const aliasRow = q === "p53" ? p53Row : -1;
      const buckets: number[][] = [[], [], [], [], [], []];
      for (let i = 0; i < proteins.length; i++) {
        const symbol = symbols[i] as string;
        let rank = NO_MATCH;
        if (accessions[i] === q || symbol === q) rank = EXACT;
        else if (rawNames[i] === q) rank = EXACT_NAME;
        else if (i === aliasRow) rank = EXACT_ALIAS;
        else if (symbol !== "" && symbol.startsWith(q)) rank = SYMBOL_PREFIX;
        else if (word.length > 1 && (names[i] as string).includes(word)) rank = WORD_PREFIX;
        else if ((rawNames[i] as string).includes(q)) rank = CONTAINS;
        if (rank !== NO_MATCH) (buckets[rank] as number[]).push(i);
      }
      const all = buckets.flat();
      return { rows: all.slice(0, Math.max(0, limit)), total: all.length };
    },
  };
}
