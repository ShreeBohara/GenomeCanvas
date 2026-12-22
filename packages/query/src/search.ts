import type { OtherNames } from "./other-names.js";
import type { ProteinRecord } from "./proteins.js";

/**
 * Find proteins by gene symbol, accession, recommended name or any other name
 * the pinned sources record, including the names of the parts a protein is cut
 * into or includes. The other names arrive later than the rest, and without
 * them the same ranks apply to what is there.
 *
 * Ranking, best first. A rank says how well the words match, and only between
 * proteins of one rank does anything else count.
 *
 *  0  the accession or gene symbol, as typed
 *  1  the whole recommended name, as typed ("insulin" is INS)
 *  2  another name of the protein, as typed
 *  3  the symbol or recommended name, ignoring punctuation
 *  4  another name of the protein, ignoring punctuation
 *  5  a symbol that starts with the query
 *  6  a recommended name that is a member of what was typed: "Actin, cytoplasmic 1"
 *  7  another name that is a member of it: "HSP70-1"
 *  8  the whole name of a part: "Bradykinin", in KNG1
 *  9  the name of a part that is a member of it: "Angiotensin-2", in AGT
 * 10  a recommended name that begins with the query as whole words
 * 11  a recommended name with those words later on
 * 12  another name that begins with the query as whole words
 * 13  another name with those words later on
 * 14  a recommended name that begins with a longer word: "Actinin"
 * 15  a recommended name with a longer word later on
 * 16  another name with a longer word
 * 17  the name of a part with those words or a longer one
 * 18  a recommended name with those words however they are spaced: "cyclin-B1" for
 *     "cyclinB1"
 * 19  another name with them however spaced: "LC3 B" for "LC3B"
 * 20  a recommended name containing the query anywhere
 *
 * What was typed counts before what it would be without its hyphens, spaces
 * and dots, because those can decide which protein is meant: "P-gp" is ABCB1,
 * while PGP is another protein's symbol.
 *
 * A name is a member of what was typed when it is the query and then only says
 * which one: a comma, or nothing more than numbers, letters, Greek letters and
 * words such as "subunit" and "light chain". "Collagen alpha-1(I) chain" is a
 * collagen; "Collagenase 3" and "Collagen and calcium-binding EGF domain-containing
 * protein 1" are not, though they begin the same way.
 *
 * A part's name comes after every name that is the protein's own and as
 * close, and after the symbols that start with the query. Retroviral proteins
 * have parts called "TM", "SU" and "IN", and those letters are far more often
 * the beginning of a symbol.
 *
 * Several proteins can carry one name, and all of them are listed. In ranks 2
 * and 4 the better known carrier comes first, by the only signals the sources
 * give. A protein whose symbol is a member of the name is first: of the three
 * called "SMN" that is SMN1. Then it is how many sources record the name, for
 * the protein or a part of it, plus how many of its names are built on it:
 * MAPK14 is "p38", and also "p38alpha" and "MAP kinase p38 alpha". If the sums
 * are the same, more names built on it count for more. Everywhere else, and
 * between equals, a shorter symbol comes first, then the symbols in
 * order with their numbers read as numbers, then the release's row order, so
 * results are the same on every run.
 */
export interface ProteinSearch {
  find(query: string, limit?: number): SearchResult;
}

export interface NameMatch {
  /** The name as its source writes it. */
  readonly name: string;
  /** Which sources give it, for example "HGNC alias". Never empty. */
  readonly sources: readonly string[];
  /** Whether the protein is called this, or only a part of it is. */
  readonly of: "protein" | "part";
}

export interface SearchResult {
  /** Rows of the release, best first, at most `limit`. */
  readonly rows: readonly number[];
  /** Per entry of `rows`: the other name that found it, or null if its symbol or recommended name did. */
  readonly foundBy: readonly (NameMatch | null)[];
  /** Every protein that matched, before the limit. */
  readonly total: number;
}

const OTHER_NAME = 2;
const OTHER_BARE = 4;
const OTHER_MEMBER = 7;
const PART_NAME = 8;
const PART_MEMBER = 9;
const OTHER_BEGINS = 12;
const OTHER_HAS = 13;
const OTHER_WORD = 16;
const PART_WORD = 17;
const OTHER_SPACED = 19;
const NO_MATCH = 21;
/** The ranks in which neither the symbol nor the recommended name matched, and whose name did. */
const OF_ANOTHER_NAME: ReadonlyMap<number, "protein" | "part"> = new Map([
  ...[OTHER_NAME, OTHER_BARE, OTHER_MEMBER, OTHER_BEGINS, OTHER_HAS, OTHER_WORD, OTHER_SPACED].map(
    (rank) => [rank, "protein"] as const,
  ),
  ...[PART_NAME, PART_MEMBER, PART_WORD].map((rank) => [rank, "part"] as const),
]);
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
// A line per name, each with a space before its first word, so that " word" finds the
// start of any word and a line break before it finds the start of a name.
const words = (folded: string) =>
  `\n${folded}\n`.replace(/[^a-z0-9\n]+/g, " ").replace(/\n ?/g, "\n ");

const GREEK_NAMES = [...new Set(Object.values(GREEK))].join("|");
// The words that say which member of a family a name is: 1, 1A, 2C9, H3, A, IV, alpha.
const WHICH = `(?:[a-z]?\\d+(?:[a-z]\\d*)?|[a-z]|[ivx]+|${GREEK_NAMES}|subunit|heavy|light|intermediate|chain|type|isoform)(?![a-z0-9])`;
const BREAK = "[^a-z0-9\\n]";

const spelledAnyWay = (plain: string) => [...plain].join(`${BREAK}*`);

/** Matches a name that is the query, whatever its punctuation, and then only says which one. */
function memberOf(plain: string): RegExp {
  // Run straight on, only a change between letters and numbers starts a new word:
  // "p38alpha" is a p38, and "p380" is not.
  const runOn = /\d$/.test(plain) ? `(?:[a-z]|${GREEK_NAMES})` : "\\d+[a-z]?";
  return new RegExp(
    `^${BREAK}*${spelledAnyWay(plain)}(?:${runOn}(?![a-z0-9]))?(?:${BREAK}+${WHICH})*${BREAK}*(?:,|$)`,
    "m",
  );
}

/** Matches a name with the query anywhere in it as a word, by the same measure of a word:
 * "p38" is in "p38alpha" and "MAP kinase p38 alpha", and not in "p380". */
function builtOn(plain: string): RegExp {
  const same = /\d$/.test(plain) ? "\\d" : "[a-z]";
  return new RegExp(`(?<![a-z0-9])${spelledAnyWay(plain)}(?!${same})`);
}

/** How a text of names has the query's words: 0 and 1 as whole words, first in a name or
 * later; 2 and 3 the same but only as the start of a longer word. Null if it has not. */
function wordsAt(text: string, word: string): 0 | 1 | 2 | 3 | null {
  if (!text.includes(word)) return null;
  const starts = text.includes(`\n${word}`);
  if (starts && (text.includes(`\n${word} `) || text.includes(`\n${word}\n`))) return 0;
  if (text.includes(`${word} `) || text.includes(`${word}\n`)) return 1;
  return starts ? 2 : 3;
}

/** A query, in the forms names are compared with. */
interface Typed {
  readonly q: string;
  readonly plain: string;
  /** Its words, with the space that stands before the first. */
  readonly word: string;
  readonly member: RegExp;
  readonly built: RegExp;
}

/** How far one name is from the query, 0 for the same, or null if it does not match. */
function distanceOf(folded: string, { q, plain, word, member, built }: Typed): number | null {
  if (folded === q) return 0;
  if (plain === "") return null;
  if (bare(folded) === plain) return 1;
  if (member.test(folded)) return 2;
  const at = wordsAt(words(folded), word);
  if (at !== null) return 3 + at;
  return built.test(folded) ? 7 : null;
}

function countBits(mask: number): number {
  let count = 0;
  for (let rest = mask; rest > 0; rest &= rest - 1) count++;
  return count;
}

/** Symbols in order, reading a run of digits as one number: CREB3 before CREB5, COL4A2
 * before COL4A10. */
function compareSymbols(a: string, b: string): number {
  const left = a.match(/\d+|\D+/g) ?? [];
  const right = b.match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const x = left[i] as string;
    const y = right[i] as string;
    if (x === y) continue;
    const byNumber = Number(x) - Number(y);
    if (!Number.isNaN(byNumber) && byNumber !== 0) return byNumber;
    return x < y ? -1 : 1;
  }
  return left.length - right.length;
}

/** The names of one kind that each protein has, folded in the three ways a query is compared. */
interface NameTexts {
  readonly folded: string;
  readonly bare: string;
  readonly words: string;
}

function textsOf(others: OtherNames | null, kind: "protein" | "part"): NameTexts[] | undefined {
  if (others === null) return undefined;
  const bits = bitsOf(others, kind);
  return others.names.map((list) => {
    const spelled = list.filter((_, i) => i % 2 === 0 && ((list[i + 1] as number) & bits) !== 0);
    if (spelled.length === 0) return { folded: "", bare: "", words: "" };
    // A line each: one scan of a line break, the query and a line break finds a whole name.
    const folded = `\n${normalise(spelled.join("\n"))}\n`;
    return { folded, bare: bare(folded), words: words(folded) };
  });
}

function bitsOf(others: OtherNames, kind: "protein" | "part"): number {
  return others.sources.filter((s) => s.of === kind).reduce((sum, s) => sum + s.bit, 0);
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
  const other = textsOf(others, "protein");
  const parts = textsOf(others, "part");

  // Where each row stands when nothing else tells two apart: shorter symbols first, those
  // without one last.
  const order = new Array<number>(proteins.length);
  proteins
    .map((_, row) => row)
    .sort((a, b) => {
      const x = symbols[a] as string;
      const y = symbols[b] as string;
      if (x === "" || y === "") return x === y ? a - b : x === "" ? 1 : -1;
      return x.length - y.length || compareSymbols(x, y) || a - b;
    })
    .forEach((row, place) => {
      order[row] = place;
    });
  const byOrder = (a: number, b: number) => (order[a] as number) - (order[b] as number);

  /** The name of that kind which the query matches best, and of those the one most sources give. */
  const nameFor = (row: number, kind: "protein" | "part", typed: Typed): NameMatch | null => {
    if (others === null) return null;
    const bits = bitsOf(others, kind);
    const list = others.names[row] ?? [];
    let best: { name: string; mask: number; distance: number } | null = null;
    for (let i = 0; i < list.length; i += 2) {
      const name = list[i] as string;
      const mask = (list[i + 1] as number) & bits;
      if (mask === 0) continue;
      const distance = distanceOf(normalise(name), typed);
      if (distance === null) continue;
      if (
        best === null ||
        distance < best.distance ||
        (distance === best.distance && countBits(mask) > countBits(best.mask))
      )
        best = { name, mask, distance };
    }
    if (best === null) return null;
    const { name, mask } = best;
    const sources = others.sources.filter((s) => (mask & s.bit) !== 0).map((s) => s.label);
    return { name, sources, of: kind };
  };

  /** How well known a carrier of a shared name is by it. See the ranking above. */
  const standing = (row: number, { plain, member, built }: Typed) => {
    const symbol = symbols[row] as string;
    let mask = 0;
    const onIt = new Set<string>();
    const add = (folded: string) => {
      if (built.test(folded)) onIt.add(bare(folded));
    };
    add(symbol);
    add(names[row] as string);
    const list = others?.names[row] ?? [];
    for (let i = 0; i < list.length; i += 2) {
      const folded = normalise(list[i] as string);
      if (bare(folded) === plain) mask |= list[i + 1] as number;
      add(folded);
    }
    return { named: member.test(symbol) ? 1 : 0, sources: countBits(mask), built: onIt.size };
  };

  const rankOf = (i: number, { q, plain, word, member, built }: Typed): number => {
    const symbol = symbols[i] as string;
    const name = names[i] as string;
    const bareName = bareNames[i] as string;
    const others = other?.[i];
    const part = parts?.[i];
    if (accessions[i] === q || symbol === q) return 0;
    if (name === q) return 1;
    if (others?.folded.includes(`\n${q}\n`)) return OTHER_NAME;
    if (plain === "") return name.includes(q) ? 20 : NO_MATCH;
    if (bareSymbols[i] === plain || bareName === plain) return 3;
    if (others?.bare.includes(`\n${plain}\n`)) return OTHER_BARE;
    if (symbol.startsWith(q) || bareSymbols[i]?.startsWith(plain)) return 5;
    // A name can only be a member of what was typed if it begins with it, and that is
    // much quicker to see.
    if (bareName.startsWith(plain) && member.test(name)) return 6;
    if (others?.bare.includes(`\n${plain}`) && member.test(others.folded)) return OTHER_MEMBER;
    if (part?.bare.includes(`\n${plain}`)) {
      if (part.bare.includes(`\n${plain}\n`)) return PART_NAME;
      if (member.test(part.folded)) return PART_MEMBER;
    }
    const inName = wordsAt(nameWords[i] as string, word);
    if (inName !== null && inName < 2) return 10 + inName;
    const inOther = others === undefined ? null : wordsAt(others.words, word);
    if (inOther !== null && inOther < 2) return OTHER_BEGINS + inOther;
    if (inName !== null) return 12 + inName;
    if (inOther !== null) return OTHER_WORD;
    if (part?.words.includes(word)) return PART_WORD;
    if (bareName.includes(plain) && built.test(name)) return 18;
    if (others?.bare.includes(plain) && built.test(others.folded)) return OTHER_SPACED;
    return name.includes(q) ? 20 : NO_MATCH;
  };

  return {
    find(query, limit = 10) {
      const q = normalise(normalise(query).slice(0, MAX_QUERY));
      if (q === "") return { rows: [], foundBy: [], total: 0 };
      const plain = bare(q);
      const typed = {
        q,
        plain,
        word: words(q).slice(1).trimEnd(),
        member: memberOf(plain),
        built: builtOn(plain),
      };
      const buckets: number[][] = Array.from({ length: NO_MATCH }, () => []);
      for (let i = 0; i < proteins.length; i++) {
        const rank = rankOf(i, typed);
        if (rank !== NO_MATCH) (buckets[rank] as number[]).push(i);
      }
      const ranked = buckets.map((rows, rank) => {
        if (rank !== OTHER_NAME && rank !== OTHER_BARE) return rows.sort(byOrder);
        // A name of punctuation alone has no words to build on.
        if (plain === "" || rows.length < 2) return rows.sort(byOrder);
        return rows
          .map((row) => ({ row, ...standing(row, typed) }))
          .sort(
            (a, b) =>
              b.named - a.named ||
              b.sources + b.built - a.sources - a.built ||
              b.built - a.built ||
              byOrder(a.row, b.row),
          )
          .map(({ row }) => row);
      });
      const all = ranked.flatMap((rows, rank) => rows.map((row) => ({ row, rank })));
      const shown = all.slice(0, Math.max(0, limit));
      return {
        rows: shown.map(({ row }) => row),
        foundBy: shown.map(({ row, rank }) => {
          const kind = OF_ANOTHER_NAME.get(rank);
          return kind === undefined ? null : nameFor(row, kind, typed);
        }),
        total: all.length,
      };
    },
  };
}
