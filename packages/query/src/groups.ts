import { ReleaseError } from "./errors.js";
import { GROUPS_FORMAT } from "./manifest.js";

/** One annotation tested in a group, as `groups/0` records it. */
export interface GroupTerm {
  readonly term: string;
  /** "family" (UniProt sequence similarity), "keyword" (UniProt keyword) or "go" (curated GO term). */
  readonly source: string;
  /** Members of the group that carry it. */
  readonly count: number;
  /** How many times more common it is in the group than on the whole map. */
  readonly fold: number;
  /** Stored as 0 when below the smallest double: show it as "below 1e-300", never 0. */
  readonly pValue: number;
  readonly qValue: number;
}

export interface Group {
  readonly group: number;
  /** Members in this release. In the sample, sizes count only the sample's members. */
  readonly size: number;
  /** The members' mean position, for placing a label. */
  readonly centre: readonly [number, number];
  /** An annotation unusually common in the group; null when none passes the test. */
  readonly label: string | null;
  readonly terms: readonly GroupTerm[];
}

type Json = Record<string, unknown>;

function invalid(detail: string): never {
  throw new ReleaseError("groups_invalid", detail);
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") invalid(`${field} is blank`);
  return value;
}

function whole(value: unknown, field: string, min: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min) {
    invalid(`${field} is not a whole number of at least ${min}`);
  }
  return value;
}

function finite(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) invalid(`${field} is not finite`);
  return value;
}

function probability(value: unknown, field: string): number {
  const p = finite(value, field);
  if (p < 0 || p > 1) invalid(`${field} is not from 0 to 1`);
  return p;
}

function parseTerm(value: unknown, field: string): GroupTerm {
  if (!isObject(value)) invalid(`${field} is not an object`);
  return {
    term: text(value.term, `${field}.term`),
    source: text(value.source, `${field}.source`),
    count: whole(value.count, `${field}.count`, 1),
    fold: finite(value.fold, `${field}.fold`),
    pValue: probability(value.p_value, `${field}.p_value`),
    qValue: probability(value.q_value, `${field}.q_value`),
  };
}

/** Check a parsed `groups/0` document. Groups are returned in the file's order. */
export function parseGroups(value: unknown): Group[] {
  if (!isObject(value)) invalid("the groups file is not a JSON object");
  if (value.format !== GROUPS_FORMAT) invalid(`format is not ${GROUPS_FORMAT}`);
  if (!Array.isArray(value.groups)) invalid("groups is not a list");
  const seen = new Set<number>();
  return value.groups.map((item: unknown, i): Group => {
    if (!isObject(item)) invalid(`groups[${i}] is not an object`);
    const group = whole(item.group, `groups[${i}].group`, 0);
    if (seen.has(group)) invalid(`groups[${i}] repeats group ${group}`);
    seen.add(group);
    const centre = item.centre;
    if (!Array.isArray(centre) || centre.length !== 2) invalid(`groups[${i}].centre is not [x, y]`);
    const label = item.label === null ? null : text(item.label, `groups[${i}].label`);
    if (!Array.isArray(item.terms)) invalid(`groups[${i}].terms is not a list`);
    const terms = item.terms.map((t: unknown, j) => parseTerm(t, `groups[${i}].terms[${j}]`));
    if (label !== null && terms.length === 0) {
      invalid(`groups[${i}] has a label and no term behind it`);
    }
    return {
      group,
      size: whole(item.size, `groups[${i}].size`, 1),
      centre: [
        finite(centre[0], `groups[${i}].centre[0]`),
        finite(centre[1], `groups[${i}].centre[1]`),
      ],
      label,
      terms,
    };
  });
}
