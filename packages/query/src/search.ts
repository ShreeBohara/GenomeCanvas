import type { OtherNames } from "./other-names.js";
import type { ProteinRecord } from "./proteins.js";

/**
 * Find proteins by gene symbol, accession, recommended name or any other name
 * the pinned sources record. The other names arrive later than the rest, and
 * without them the same ranks apply to what is there.
 *
 * Ranking, best first. What was typed counts before what it would be without
 * its hyphens, spaces and dots, because those can decide which protein is
 * meant: "P-gp" is ABCB1, while PGP is another protein's symbol.
 *
 *  0  the accession or gene symbol, as typed
 *  1  the whole recommended name, as typed ("insulin" is INS)
 *  2  another name, as typed
 *  3  the symbol or recommended name, ignoring punctuation
 *  4  another name, ignoring punctuation
 *  5  a symbol that starts with the query
 *  6  a word of the recommended name that starts with it
 *  7  a word of another name that starts with it
 *  8  the recommended name containing it anywhere
 *
 * Several proteins can carry one name, and all of them are listed. In ranks 2
 * and 4 the better known carrier comes first, by the only signals the sources
 * give: how many of them record the name, plus how many of the protein's names
 * are built on it (MAPK14 is "p38", and also "p38alpha" and "MAP kinase p38
 * alpha"). Everywhere else, and between equals, a shorter symbol comes first,
 * then the release's row order, so results are the same on every run.
 */
export interface ProteinSearch {
  find(query: string, limit?: number): SearchResult;
}

export interface NameMatch {
  /** The name as its source writes it. */
  readonly name: string;
  /** Which sources give it, for example "HGNC alias". Never empty. */
  readonly sources: readonly string[];
}

export interface SearchResult {
  /** Rows of the release, best first, at most `limit`. */
  readonly rows: readonly number[];
  /** Per entry of `rows`: the other name that found it, or null if its own symbol or name did. */
  readonly foundBy: readonly (NameMatch | null)[];
  /** Every protein that matched, before the limit. */
  readonly total: number;
}

const OTHER_NAME = 2;
const OTHER_BARE = 4;
const OTHER_WORD = 7;
const NO_MATCH = 9;
const MAX_QUERY = 128;

const GREEK: Readonly<Record<string, string>> = {
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ι: "iota",
  κ: "kappa",
  λ: "lambda",
  μ: "mu",
  ν: "nu",
  ξ: "xi",
  ο: "omicron",
  π: "pi",
  ρ: "rho",
  σ: "sigma",
  ς: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
};

/** Lower case, accents removed, Greek letters spelled out: "TNF-α" and "TNF-alpha" meet. */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[α-ω]/g, (letter) => GREEK[letter] ?? letter)
    .trim();
}

// Both keep line breaks, which separate the names of one protein.
const bare = (folded: string) => folded.replace(/[^a-z0-9\n]+/g, "");
// A leading space on every name lets " word" find the start of any word, the first included.
const words = (folded: string) =>
  ` ${folded.replace(/[^a-z0-9\n]+/g, " ").replaceAll("\n", "\n ")}`;

const isDigit = (character: string) => character >= "0" && character <= "9";

/** Whether a name has the query as a word, or as a word run on into a number or a letter:
 * "p38" is in "p38alpha" and "MAP kinase p38 alpha", and not in "p380". */
function builtOn(folded: string, query: string): boolean {
  const parts = folded.split(/[^a-z0-9]+/).filter((part) => part !== "");
  return parts.some((_, i) => {
    const rest = parts.slice(i).join("");
    if (!rest.startsWith(query)) return false;
    const next = rest.charAt(query.length);
    return next === "" || isDigit(next) !== isDigit(query.charAt(query.length - 1));
  });
}

function countBits(mask: number): number {
  let count = 0;
  for (let rest = mask; rest > 0; rest &= rest - 1) count++;
  return count;
}

export function createProteinSearch(
  proteins: readonly ProteinRecord[],
  others: OtherNames | null = null,
): ProteinSearch {
  const accessions = proteins.map((p) => p.accession.toLowerCase());
  const symbols = proteins.map((p) => (p.geneSymbol === null ? "" : normalise(p.geneSymbol)));
  const bareSymbols = symbols.map(bare);
  const names = proteins.map((p) => (p.name === null ? "" : normalise(p.name)));
  const bareNames = names.map(bare);
  const nameWords = names.map(words);
  // Per protein, all its other names in one text, a line each: one scan of a line
  // break, the query and a line break finds a whole name.
  const otherNames = others?.names.map((list) => {
    const spelled = list.filter((entry) => typeof entry === "string").join("\n");
    return spelled === "" ? "" : `\n${normalise(spelled)}\n`;
  });
  const otherBare = otherNames?.map(bare);
  const otherWords = otherNames?.map(words);

  // A protein without a symbol comes after those with one.
  const lengths = symbols.map((symbol) => symbol.length || Number.MAX_SAFE_INTEGER);
  const byLength = (a: number, b: number) =>
    (lengths[a] as number) - (lengths[b] as number) || a - b;

  /** The protein's other name that a query found, preferring the one most sources give. */
  const nameFor = (row: number, rank: number, q: string, plain: string, word: string) => {
    const list = others?.names[row] ?? [];
    let found: { name: string; mask: number } | null = null;
    for (let i = 0; i < list.length; i += 2) {
      const name = list[i] as string;
      const mask = list[i + 1] as number;
      const folded = normalise(name);
      const matches =
        rank === OTHER_NAME
          ? folded === q
          : rank === OTHER_BARE
            ? bare(folded) === plain
            : words(folded).includes(word);
      if (matches && (found === null || countBits(mask) > countBits(found.mask)))
        found = { name, mask };
    }
    return found;
  };

  /** How many sources give the name, plus how many of the protein's names are built on it. */
  const standing = (row: number, rank: number, q: string, plain: string) => {
    let mask = 0;
    const built = new Set<string>();
    const list = others?.names[row] ?? [];
    for (let i = 0; i < list.length; i += 2) {
      const folded = normalise(list[i] as string);
      if (rank === OTHER_NAME ? folded === q || bare(folded) === plain : bare(folded) === plain)
        mask |= list[i + 1] as number;
      if (plain !== "" && builtOn(folded, plain)) built.add(bare(folded));
    }
    const own = names[row] as string;
    if (plain !== "" && builtOn(own, plain)) built.add(bare(own));
    const sources = countBits(mask);
    return { sources, total: sources + built.size };
  };

  return {
    find(query, limit = 10) {
      const q = normalise(normalise(query).slice(0, MAX_QUERY));
      if (q === "") return { rows: [], foundBy: [], total: 0 };
      const plain = bare(q);
      const word = words(q).trimEnd();
      const line = `\n${q}\n`;
      const bareLine = `\n${plain}\n`;
      const buckets: number[][] = Array.from({ length: NO_MATCH }, () => []);
      for (let i = 0; i < proteins.length; i++) {
        const symbol = symbols[i] as string;
        const name = names[i] as string;
        const bareSymbol = bareSymbols[i] as string;
        let rank = NO_MATCH;
        if (accessions[i] === q || symbol === q) rank = 0;
        else if (name === q) rank = 1;
        else if (otherNames?.[i]?.includes(line)) rank = OTHER_NAME;
        else if (plain !== "" && (bareSymbol === plain || bareNames[i] === plain)) rank = 3;
        else if (plain !== "" && otherBare?.[i]?.includes(bareLine)) rank = OTHER_BARE;
        else if (symbol.startsWith(q) || (plain !== "" && bareSymbol.startsWith(plain))) rank = 5;
        else if (word !== "" && (nameWords[i] as string).includes(word)) rank = 6;
        else if (word !== "" && otherWords?.[i]?.includes(word)) rank = OTHER_WORD;
        else if (name.includes(q)) rank = 8;
        if (rank !== NO_MATCH) (buckets[rank] as number[]).push(i);
      }
      const ranked = buckets.map((rows, rank) => {
        if (rank !== OTHER_NAME && rank !== OTHER_BARE) return rows.sort(byLength);
        return rows
          .map((row) => ({ row, ...standing(row, rank, q, plain) }))
          .sort((a, b) => b.total - a.total || b.sources - a.sources || byLength(a.row, b.row))
          .map(({ row }) => row);
      });
      const all = ranked.flatMap((rows, rank) => rows.map((row) => ({ row, rank })));
      const shown = all.slice(0, Math.max(0, limit));
      return {
        rows: shown.map(({ row }) => row),
        foundBy: shown.map(({ row, rank }) => {
          if (rank !== OTHER_NAME && rank !== OTHER_BARE && rank !== OTHER_WORD) return null;
          const found = nameFor(row, rank, q, plain, word);
          if (found === null || others === null) return null;
          const sources = others.sources.filter((s) => (found.mask & s.bit) !== 0);
          return { name: found.name, sources: sources.map((s) => s.label) };
        }),
        total: all.length,
      };
    },
  };
}
