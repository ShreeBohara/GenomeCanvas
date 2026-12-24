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
 * 14  the name of a part with those words: "Met-enkephalin", in PENK
 * 15  a recommended name that begins with a longer word: "Actinin"
 * 16  a recommended name with a longer word later on
 * 17  another name with a longer word
 * 18  the name of a part with a longer word
 * 19  a recommended name with those words however they are spaced: "cyclin-B1" for
 *     "cyclinB1"
 * 20  another name with them however spaced: "LC3 B" for "LC3B"
 * 21  a recommended name containing the query anywhere
 * 22  a recommended name with every typed word somewhere: "Collagen alpha-1(IV) chain"
 *     for "collagen IV"
 * 23  another name with every word: "GABA(A) receptor subunit alpha-1" for "GABA receptor"
 * 24  the name of a part with every word
 * 25, 26, 27  the same three, where a typed word may be the start of a longer one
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
 * Ranks 22 to 27 are for words typed with a space between them, which must all be in
 * one name, in any order, and one of them must have three characters. "alpha-SMA" is
 * one word to who types it, and SGTA, "Small glutamine-rich ... protein alpha", is not
 * what they mean. Two names that share the words between them are no match. A word of
 * one or two letters is the start of too many others to count as one, so it has to
 * stand alone or before a number: the "a" of "protein kinase A" is not "activated",
 * and "D" is in "D3". A number is never the start of a longer number.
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
 * between equals, a shorter symbol comes first, then the symbols in order with their
 * numbers read as numbers, then the release's row order, so results are the same on
 * every run.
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
const SYMBOL_BEGINS = 5;
const OTHER_MEMBER = 7;
const PART_NAME = 8;
const PART_MEMBER = 9;
const OTHER_BEGINS = 12;
const OTHER_HAS = 13;
const PART_HAS = 14;
const NAME_WORD = 15;
const OTHER_WORD = 17;
const PART_WORD = 18;
const NAME_SPACED = 19;
const OTHER_SPACED = 20;
const NAME_CONTAINS = 21;
const EVERY_WORD = 22;
const EVERY_WORD_STARTED = 25;
const NO_MATCH = 28;
/** The ranks in which neither the symbol nor the recommended name matched, and whose name did. */
const OF_ANOTHER_NAME: ReadonlyMap<number, "protein" | "part"> = new Map([
  ...[
    OTHER_NAME,
    OTHER_BARE,
    OTHER_MEMBER,
    OTHER_BEGINS,
    OTHER_HAS,
    OTHER_WORD,
    OTHER_SPACED,
    EVERY_WORD + 1,
    EVERY_WORD_STARTED + 1,
  ].map((rank) => [rank, "protein"] as const),
  ...[PART_NAME, PART_MEMBER, PART_HAS, PART_WORD, EVERY_WORD + 2, EVERY_WORD_STARTED + 2].map(
    (rank) => [rank, "part"] as const,
  ),
]);
/** The ranks in which several proteins carry the very name that was typed. */
const SHARED: ReadonlySet<number> = new Set([OTHER_NAME, OTHER_BARE]);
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
// A line per name, with a space around each word, so that " word" finds the start of any
// word, " word " a whole one, and a line break before it the start of a name.
const words = (folded: string) =>
  `\n${folded}\n`.replace(/[^a-z0-9\n]+/g, " ").replace(/ ?\n ?/g, " \n ");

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

/** Words typed apart, and how to tell whether one name has them all, in any order. */
interface Scattered {
  /** Each with the space before it, the longest first: the least likely to be there. */
  readonly each: readonly string[];
  readonly whole: RegExp;
  readonly started: RegExp;
}

function scatteredOf(q: string, word: string): Scattered | null {
  if (!q.includes(" ")) return null;
  const each = [...new Set(word.trim().split(" "))].sort((a, b) => b.length - a.length);
  if (each.length < 2 || (each[0] as string).length < 3) return null;
  // A line of the text is one name, so what looks ahead from its start stays in that name.
  const all = (end: (typed: string) => string) =>
    new RegExp(`^${each.map((typed) => `(?=.* ${typed}${end(typed)})`).join("")}`, "m");
  return {
    each: each.map((typed) => ` ${typed}`),
    whole: all(() => "(?![a-z0-9])"),
    started: all((typed) => {
      if (/\d$/.test(typed)) return "(?!\\d)";
      return typed.length < 3 ? "(?![a-z])" : "";
    }),
  };
}

/** How a text of names has the query's words: 0 and 1 as whole words, first in a name or
 * later; 2 and 3 the same but only as the start of a longer word. Null if it has not. */
function wordsAt(text: string, look: Looks): 0 | 1 | 2 | 3 | null {
  if (!text.includes(look.word)) return null;
  if (text.includes(look.wholeFirst)) return 0;
  if (text.includes(look.whole)) return 1;
  return text.includes(look.first) ? 2 : 3;
}

/** What to look for in the texts. Made once for a query, not again for every protein. */
interface Looks {
  readonly word: string;
  readonly whole: string;
  readonly first: string;
  readonly wholeFirst: string;
  /** A name that is the query, the same without punctuation, and one that begins so. */
  readonly name: string;
  readonly bareName: string;
  readonly bareFirst: string;
}

function looksFor(q: string, plain: string): Looks {
  const word = ` ${words(q).trim()}`;
  return {
    word,
    whole: `${word} `,
    first: `\n${word}`,
    wholeFirst: `\n${word} `,
    name: `\n${q}\n`,
    bareName: `\n${plain}\n`,
    bareFirst: `\n${plain}`,
  };
}

/** A query, in the forms names are compared with. */
interface Typed {
  readonly q: string;
  readonly plain: string;
  readonly look: Looks;
  readonly member: RegExp;
  readonly built: RegExp;
  /** Null for a query of one word. */
  readonly scattered: Scattered | null;
}

/** How far one name is from the query, 0 for the same, or null if it does not match. */
function distanceOf(folded: string, typed: Typed): number | null {
  const { q, plain, look, member, built, scattered } = typed;
  if (folded === q) return 0;
  if (plain === "") return null;
  if (bare(folded) === plain) return 1;
  if (member.test(folded)) return 2;
  const text = words(folded);
  const at = wordsAt(text, look);
  if (at !== null) return 3 + at;
  if (built.test(folded)) return 7;
  if (scattered?.whole.test(text)) return 8;
  return scattered?.started.test(text) ? 9 : null;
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

  // Everything a protein can be found by, without punctuation. Whatever the rank, the query
  // or each of its words is in here, so one look settles it for most proteins.
  const everything = proteins.map((_, i) =>
    [accessions[i], bareSymbols[i], bareNames[i], other?.[i]?.bare, parts?.[i]?.bare].join("\n"),
  );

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

  /** The rank of a protein that has every typed word in one name, tried when nothing else fits. */
  const rankOfEvery = (i: number, { each, whole, started }: Scattered): number => {
    if (!each.every((w) => (everything[i] as string).includes(w.slice(1)))) return NO_MATCH;
    const texts = [nameWords[i], other?.[i]?.words, parts?.[i]?.words];
    // Whether the words are there at all is much quicker to see than how.
    const holding = texts.map((text) => text !== undefined && each.every((w) => text.includes(w)));
    if (!holding.includes(true)) return NO_MATCH;
    const at = (pattern: RegExp) =>
      texts.findIndex((text, kind) => holding[kind] === true && pattern.test(text as string));
    const all = at(whole);
    if (all !== -1) return EVERY_WORD + all;
    const begun = at(started);
    return begun === -1 ? NO_MATCH : EVERY_WORD_STARTED + begun;
  };

  /** The rank of a protein that is what was typed, or whose symbol starts with it. */
  const rankOfSame = (i: number, { q, plain, look }: Typed): number | null => {
    const symbol = symbols[i] as string;
    const name = names[i] as string;
    const others = other?.[i];
    if (accessions[i] === q || symbol === q) return 0;
    if (name === q) return 1;
    if (others?.folded.includes(look.name)) return OTHER_NAME;
    if (plain === "") return name.includes(q) ? NAME_CONTAINS : NO_MATCH;
    if (bareSymbols[i] === plain || bareNames[i] === plain) return 3;
    if (others?.bare.includes(look.bareName)) return OTHER_BARE;
    if (symbol.startsWith(q) || bareSymbols[i]?.startsWith(plain)) return SYMBOL_BEGINS;
    return null;
  };

  /** The rank of a protein whose names only have what was typed in them. */
  const rankOfNames = (i: number, typed: Typed): number => {
    const { q, plain, look, member, built, scattered } = typed;
    const name = names[i] as string;
    const bareName = bareNames[i] as string;
    const others = other?.[i];
    const part = parts?.[i];
    // A name can only be a member of what was typed if it begins with it, and that is
    // much quicker to see.
    if (bareName.startsWith(plain) && member.test(name)) return 6;
    if (others?.bare.includes(look.bareFirst) && member.test(others.folded)) return OTHER_MEMBER;
    if (part?.bare.includes(look.bareFirst)) {
      if (part.bare.includes(look.bareName)) return PART_NAME;
      if (member.test(part.folded)) return PART_MEMBER;
    }
    const inName = wordsAt(nameWords[i] as string, look);
    if (inName !== null && inName < 2) return 10 + inName;
    const inOther = others === undefined ? null : wordsAt(others.words, look);
    if (inOther !== null && inOther < 2) return OTHER_BEGINS + inOther;
    const inPart = part === undefined ? null : wordsAt(part.words, look);
    if (inPart !== null && inPart < 2) return PART_HAS;
    if (inName !== null) return NAME_WORD + inName - 2;
    if (inOther !== null) return OTHER_WORD;
    if (inPart !== null) return PART_WORD;
    // One or two letters spaced differently are other words, not the same one.
    if (plain.length > 2) {
      if (bareName.includes(plain) && built.test(name)) return NAME_SPACED;
      if (others?.bare.includes(plain) && built.test(others.folded)) return OTHER_SPACED;
    }
    if (name.includes(q)) return NAME_CONTAINS;
    return scattered === null ? NO_MATCH : rankOfEvery(i, scattered);
  };

  /** Whether a protein matches one letter or digit in any rank after the symbols. */
  const hasLetter = (i: number, { q, look }: Typed): boolean =>
    (names[i] as string).includes(q) ||
    (nameWords[i] as string).includes(look.word) ||
    other?.[i]?.words.includes(look.word) === true ||
    parts?.[i]?.words.includes(look.word) === true;

  return {
    find(query, limit = 10) {
      const q = normalise(normalise(query).slice(0, MAX_QUERY));
      if (q === "") return { rows: [], foundBy: [], total: 0 };
      const plain = bare(q);
      const look = looksFor(q, plain);
      const typed = {
        q,
        plain,
        look,
        scattered: scatteredOf(q, look.word),
        member: memberOf(plain),
        built: builtOn(plain),
      };
      const buckets: number[][] = Array.from({ length: NO_MATCH }, () => []);
      let total = 0;
      let near = 0;
      for (let row = 0; row < proteins.length; row++) {
        let rank = NO_MATCH;
        if ((everything[row] as string).includes(plain)) {
          const same = rankOfSame(row, typed);
          if (same !== null) {
            near++;
            rank = same;
          } else if (plain.length === 1 && near >= limit) {
            // Most proteins have a name with any one letter, and the list is already full of
            // better ones. How well the rest match is not shown, only how many there are.
            if (hasLetter(row, typed)) total++;
            continue;
          } else rank = rankOfNames(row, typed);
        } else if (typed.scattered !== null) rank = rankOfEvery(row, typed.scattered);
        if (rank === NO_MATCH) continue;
        (buckets[rank] as number[]).push(row);
        total++;
      }
      // A name of punctuation alone has no words to build on.
      for (const rank of plain === "" ? [] : SHARED) {
        const carriers = buckets[rank] as number[];
        if (carriers.length < 2) continue;
        buckets[rank] = carriers
          .map((row) => ({ row, ...standing(row, typed) }))
          .sort(
            (a, b) =>
              b.named - a.named ||
              b.sources + b.built - a.sources - a.built ||
              b.built - a.built ||
              byOrder(a.row, b.row),
          )
          .map(({ row }) => row);
      }
      const shown: { row: number; rank: number }[] = [];
      buckets.forEach((rows, rank) => {
        const room = Math.max(0, limit - shown.length);
        if (room === 0) return;
        if (!SHARED.has(rank) || plain === "") rows.sort(byOrder);
        for (const row of rows.slice(0, room)) shown.push({ row, rank });
      });
      return {
        rows: shown.map(({ row }) => row),
        foundBy: shown.map(({ row, rank }) => {
          const kind = OF_ANOTHER_NAME.get(rank);
          return kind === undefined ? null : nameFor(row, kind, typed);
        }),
        total,
      };
    },
  };
}
