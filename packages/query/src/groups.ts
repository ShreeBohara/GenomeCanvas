import { ReleaseError } from "./errors.js";
import { GROUPS_FORMATS } from "./manifest.js";

/** How a name's words relate to its term's (see `docs/formats/groups-1.md`). */
export type NameWording = "verbatim" | "capitalised" | "reworded";

const WORDINGS: readonly NameWording[] = ["verbatim", "capitalised", "reworded"];

/** One annotation tested in a group: one of the five most significant that could name it. */
export interface GroupTerm {
  readonly term: string;
  readonly termId: string;
  /** "family" (UniProt sequence similarity), "keyword" (UniProt keyword) or "go" (curated GO term). */
  readonly source: string;
  /** 1 for the group's most significant term. */
  readonly rank: number;
  /** Members of the group that carry it. */
  readonly count: number;
  /** How many times more common it is in the group than on the whole map. */
  readonly fold: number;
  /** Stored as 0 when below the smallest double: show it as "below 1e-300", never 0. */
  readonly pValue: number;
  readonly qValue: number;
  /** Kept off the map as too broad to name a group; null where the edition did not record it. */
  readonly broad: boolean | null;
  /** The group this term names, when it names one; null otherwise or where not recorded. */
  readonly namesGroup: number | null;
}

/** A group's name and the evidence for it. */
export interface GroupName {
  /** The words to show. */
  readonly text: string;
  /** "verbatim": the vocabulary's words; "capitalised": with a capital first letter only; "reworded": GenomeCanvas's shorter wording. */
  readonly wording: NameWording;
  /** The term in its vocabulary's own words, to show beside a name that is not verbatim. */
  readonly term: string;
  readonly termId: string;
  readonly source: string;
  readonly rank: number;
  readonly count: number;
  readonly fold: number;
  readonly pValue: number;
  readonly qValue: number;
  /** Why GenomeCanvas reworded it; null unless reworded. */
  readonly reason: string | null;
}

/** The member a group's name stands on (see `docs/formats/groups-2.md`). */
export interface GroupPlace {
  readonly accession: string;
  /** How many of the placed proteins nearest to it were counted, itself included. */
  readonly nearest: number;
  /** How many of those belong to the group. */
  readonly own: number;
}

export interface Group {
  readonly group: number;
  /** Members in this release. In the sample, sizes count only the sample's members. */
  readonly size: number;
  /** Where its name stands: `place`'s protein, or the members' mean in an edition without one. */
  readonly point: readonly [number, number];
  readonly place: GroupPlace | null;
  /** The name to show, `name.text`; null when the group has no name. */
  readonly label: string | null;
  readonly name: GroupName | null;
  readonly terms: readonly GroupTerm[];
}

type Json = Record<string, unknown>;
type GroupsFormat = (typeof GROUPS_FORMATS)[number];

function invalid(detail: string): never {
  throw new ReleaseError("groups_invalid", detail);
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function object(value: unknown, field: string): Json {
  if (!isObject(value)) invalid(`${field} is not an object`);
  return value;
}

function list(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) invalid(`${field} is not a list`);
  return value;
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

/** What two names must differ in to count as different: not case, hyphens or spacing. */
export function nameKey(name: string): string {
  return name.toLowerCase().replaceAll("-", " ").split(/\s+/).filter(Boolean).join(" ");
}

function evidence(value: Json, field: string) {
  return {
    term: text(value.term, `${field}.term`),
    termId: text(value.term_id, `${field}.term_id`),
    source: text(value.source, `${field}.source`),
    rank: whole(value.rank, `${field}.rank`, 1),
    count: whole(value.count, `${field}.count`, 1),
    fold: finite(value.fold, `${field}.fold`),
    pValue: probability(value.p_value, `${field}.p_value`),
    qValue: probability(value.q_value, `${field}.q_value`),
  };
}

function parseTerm(value: unknown, field: string, current: boolean): GroupTerm {
  const item = object(value, field);
  let broad: boolean | null = null;
  let namesGroup: number | null = null;
  if (current) {
    if (typeof item.broad !== "boolean") invalid(`${field}.broad is not true or false`);
    broad = item.broad;
    if (item.names_group !== null) namesGroup = whole(item.names_group, `${field}.names_group`, 0);
  }
  return { ...evidence(item, field), broad, namesGroup };
}

function position(value: unknown, field: string): readonly [number, number] {
  if (!Array.isArray(value) || value.length !== 2) invalid(`${field} is not [x, y]`);
  return [finite(value[0], `${field}[0]`), finite(value[1], `${field}[1]`)];
}

/** groups/0 and groups/1 gave the members' mean; groups/2 gives a member of the group. */
function standing(item: Json, field: string, format: GroupsFormat): Pick<Group, "point" | "place"> {
  if (format !== "groups/2")
    return { point: position(item.centre, `${field}.centre`), place: null };
  const value = object(item.place, `${field}.place`);
  const nearest = whole(value.nearest, `${field}.place.nearest`, 1);
  const own = whole(value.own, `${field}.place.own`, 1);
  if (own > nearest) invalid(`${field}.place.own is more than the proteins counted`);
  const accession = text(value.accession, `${field}.place.accession`);
  return { point: position(value.at, `${field}.place.at`), place: { accession, nearest, own } };
}

function base(item: Json, field: string, format: GroupsFormat) {
  const current = format !== "groups/0";
  return {
    group: whole(item.group, `${field}.group`, 0),
    size: whole(item.size, `${field}.size`, 1),
    ...standing(item, field, format),
    label: item.label === null ? null : text(item.label, `${field}.label`),
    terms: list(item.terms, `${field}.terms`).map((t, j) =>
      parseTerm(t, `${field}.terms[${j}]`, current),
    ),
  };
}

/** groups/0 named a group by its most significant passing term, in the vocabulary's words. */
function parseVersion0(item: Json, field: string): Group {
  const group = base(item, field, "groups/0");
  if (group.label === null) return { ...group, name: null };
  const termId = text(item.label_term_id, `${field}.label_term_id`);
  const behind = group.terms.find((t) => t.termId === termId);
  if (behind === undefined) invalid(`${field} has a label and no term behind it`);
  const name: GroupName = {
    text: group.label,
    wording: "verbatim",
    term: behind.term,
    termId: behind.termId,
    source: behind.source,
    rank: behind.rank,
    count: behind.count,
    fold: behind.fold,
    pValue: behind.pValue,
    qValue: behind.qValue,
    reason: null,
  };
  return { ...group, name };
}

interface Rule {
  readonly broad: ReadonlySet<string>;
  readonly rewordings: ReadonlyMap<string, { term: string; wording: string; reason: string }>;
  readonly coverageMin: number;
}

function parseRule(value: unknown): Rule {
  const rule = object(value, "rule");
  const broad = list(rule.broad_terms, "rule.broad_terms").map((row, i) =>
    text(object(row, `rule.broad_terms[${i}]`).term_id, `rule.broad_terms[${i}].term_id`),
  );
  const rewordings = list(rule.rewordings, "rule.rewordings").map((value, i) => {
    const row = object(value, `rule.rewordings[${i}]`);
    const field = `rule.rewordings[${i}]`;
    return [
      text(row.term_id, `${field}.term_id`),
      {
        term: text(row.term, `${field}.term`),
        wording: text(row.wording, `${field}.wording`),
        reason: text(row.reason, `${field}.reason`),
      },
    ] as const;
  });
  const coverageMin = probability(rule.coverage_min, "rule.coverage_min");
  return { broad: new Set(broad), rewordings: new Map(rewordings), coverageMin };
}

/** groups/1 added the naming rule: no broad terms, no shared names, the vocabulary's words kept. */
function parseNamed(item: Json, field: string, format: GroupsFormat, rule: Rule): Group {
  const group = base(item, field, format);
  if (item.name === null) {
    if (group.label !== null) invalid(`${field} has a label and no name`);
    return { ...group, name: null };
  }
  const value = object(item.name, `${field}.name`);
  const named = evidence(value, `${field}.name`);
  const shown = text(value.text, `${field}.name.text`);
  const wording = WORDINGS.find((w) => w === value.wording);
  if (wording === undefined) invalid(`${field}.name.wording is not one of ${WORDINGS.join(", ")}`);
  if (group.label !== shown) invalid(`${field}.label is not its name`);
  if (rule.broad.has(named.termId)) invalid(`${field} is named by a broad term`);
  if (named.count < rule.coverageMin * group.size) {
    invalid(`${field} is named by a term too few of its members carry`);
  }
  const rewording = rule.rewordings.get(named.termId);
  const expected = {
    verbatim: named.term,
    capitalised: named.term.charAt(0).toUpperCase() + named.term.slice(1),
    reworded: rewording?.term === named.term ? rewording.wording : undefined,
  }[wording];
  if (shown !== expected || (wording === "capitalised" && shown === named.term)) {
    invalid(`${field}.name.text does not follow from its term and wording`);
  }
  const reason = wording === "reworded" && rewording !== undefined ? rewording.reason : null;
  return { ...group, name: { ...named, text: shown, wording, reason } };
}

/**
 * Check a parsed groups document in any format of `GROUPS_FORMATS`. Groups are
 * returned in the file's order. `format`, when given, is what the manifest
 * says the file is, and the document must agree.
 */
export function parseGroups(value: unknown, format?: string): Group[] {
  if (!isObject(value)) invalid("the groups file is not a JSON object");
  const declared = GROUPS_FORMATS.find((f) => f === value.format);
  if (declared === undefined) invalid(`format is not one of ${GROUPS_FORMATS.join(", ")}`);
  if (format !== undefined && format !== declared) invalid(`format is not ${format}`);
  const rule = declared === "groups/0" ? null : parseRule(value.rule);
  const seen = new Set<number>();
  const names = new Map<string, number>();
  return list(value.groups, "groups").map((entry, i): Group => {
    const field = `groups[${i}]`;
    const item = object(entry, field);
    const group =
      rule === null ? parseVersion0(item, field) : parseNamed(item, field, declared, rule);
    if (seen.has(group.group)) invalid(`${field} repeats group ${group.group}`);
    seen.add(group.group);
    if (rule !== null && group.label !== null) {
      const other = names.get(nameKey(group.label));
      if (other !== undefined) invalid(`groups ${other} and ${group.group} share a name`);
      names.set(nameKey(group.label), group.group);
    }
    return group;
  });
}
