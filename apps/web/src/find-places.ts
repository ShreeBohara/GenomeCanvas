// What the command bar finds besides proteins: the map's named regions, the
// roles, and what can be done with the map. Pure, so its order is tested
// without a browser. Every name comes from the release.
import type { Category, Group } from "@genomecanvas/query";

export type Place =
  | {
      readonly kind: "region";
      readonly group: number;
      readonly label: string;
      /** The annotation's own wording, where the name is a shorter one. */
      readonly term: string | null;
      readonly size: number;
    }
  | { readonly kind: "role"; readonly id: string; readonly label: string };

export interface Places {
  readonly found: readonly Place[];
  /**
   * Whether a name begins with what was typed or has it as whole words, so it is
   * likelier meant than a protein that only has the word in a name of its own.
   */
  readonly likely: boolean;
}

const MOST_REGIONS = 3;
const MOST_ROLES = 2;
/** Shorter than this, what is typed is the start of many symbols and of no one region. */
const LEAST = 3;

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * 0 for the whole name, 1 when the name begins with the query, 2 when it has the
 * query's words, 3 when its words only begin with them.
 */
type Rank = 0 | 1 | 2 | 3;

function rank(name: string, query: string): Rank | null {
  const asked = words(query);
  const has = words(name);
  if (asked.length === 0 || !asked.every((word) => has.some((other) => other.startsWith(word))))
    return null;
  if (has.join(" ") === asked.join(" ")) return 0;
  if (has.join(" ").startsWith(asked.join(" "))) return 1;
  return asked.every((word) => has.includes(word)) ? 2 : 3;
}

const best = (...ranks: (Rank | null)[]) =>
  ranks.reduce<Rank | null>((a, b) => (a === null || (b !== null && b < a) ? b : a), null);

/** The best matches among the regions, the larger first, and among the roles, the better first. */
export function findPlaces(
  query: string,
  groups: readonly Group[],
  roles: readonly Category[],
): Places {
  if (query.trim().length < LEAST) return { found: [], likely: false };
  const regions = groups
    .flatMap((group) => {
      if (group.label === null) return [];
      const term = group.name?.wording === "reworded" ? group.name.term : null;
      const at = best(rank(group.label, query), term === null ? null : rank(term, query));
      const { group: number, label, size } = group;
      return at === null
        ? []
        : [{ at, place: { kind: "region" as const, group: number, label, term, size } }];
    })
    .sort((a, b) => a.at - b.at || b.place.size - a.place.size || a.place.group - b.place.group)
    .slice(0, MOST_REGIONS);
  const named = roles
    .flatMap(({ id, label }) => {
      const at = rank(label, query);
      return at === null ? [] : [{ at, place: { kind: "role" as const, id, label } }];
    })
    .slice(0, MOST_ROLES);
  const all: { at: Rank; place: Place }[] = [...regions, ...named].sort((a, b) => a.at - b.at);
  return { found: all.map(({ place }) => place), likely: all.some(({ at }) => at < 3) };
}

/** Whether what was typed asks for this action by name. */
export const asksFor = (action: string, query: string) =>
  query.trim().length >= LEAST && rank(action, query) !== null;
