// The typed command vocabulary (plan section 4.5; decision records 6 and 13).
// Every change to what the reader sees is a command; a command is validated
// against the loaded release before a pure reducer applies it. Commands say
// what, never how: no camera pose is ever part of one.

import { type EntityId, type EntityIdError, entityKind, parseEntityId } from "./ids.js";

/** Focus on one entity. The first member of the vocabulary; more follow in Phase 5. */
export interface FocusCommand {
  readonly type: "focus";
  readonly entity: EntityId;
}

/** Row is resolved by validation against the current map, never accepted from the caller. */
export interface CompareShapesCommand {
  readonly type: "compare-shapes";
  readonly entity: EntityId;
  readonly row: number;
}
export type Command = FocusCommand | CompareShapesCommand;

/** What the commands so far control. */
export interface ViewState {
  readonly focus: EntityId | null;
}

export const INITIAL_VIEW: ViewState = { focus: null };

/**
 * The release a command is checked against. Only the release knows which
 * identifiers exist, so the vocabulary asks it rather than guessing.
 */
export interface Catalogue {
  has(id: EntityId): boolean;
  placedRow?(id: EntityId): number | undefined;
}

/**
 * Why a command was refused. Codes for callers; an interface turns them into
 * words. `not_in_release` carries the identifier so the words can name it.
 */
export type Rejection =
  | { readonly code: "not_a_command" }
  | { readonly code: "unknown_type"; readonly type: string }
  | {
      readonly code: "malformed_identifier";
      readonly input: string;
      readonly reason: EntityIdError;
    }
  | { readonly code: "no_map_position"; readonly entity: EntityId }
  | { readonly code: "not_in_release"; readonly entity: EntityId }
  | { readonly code: "several_entities"; readonly count: number };

export type Validation =
  | { readonly ok: true; readonly command: Command }
  | { readonly ok: false; readonly rejection: Rejection };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Check something that claims to be a command against the release. Accepts
 * unknown input because commands arrive from links, keys, clicks and, later,
 * the Guide and outside assistants: nothing is trusted because of where it came from.
 */
export function validateCommand(input: unknown, catalogue: Catalogue): Validation {
  if (!isObject(input) || typeof input.type !== "string") {
    return { ok: false, rejection: { code: "not_a_command" } };
  }
  if (input.type !== "focus" && input.type !== "compare-shapes") {
    return { ok: false, rejection: { code: "unknown_type", type: input.type.slice(0, 64) } };
  }
  const raw = input.entity;
  // A link with the same key twice (?focus=A&focus=B) names several; a focus takes one.
  if (Array.isArray(raw)) {
    return { ok: false, rejection: { code: "several_entities", count: raw.length } };
  }
  if (typeof raw !== "string") {
    return { ok: false, rejection: { code: "malformed_identifier", input: "", reason: "empty" } };
  }
  const parsed = parseEntityId(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      rejection: { code: "malformed_identifier", input: raw.slice(0, 128), reason: parsed.error },
    };
  }
  if (!catalogue.has(parsed.id)) {
    return { ok: false, rejection: { code: "not_in_release", entity: parsed.id } };
  }
  if (input.type === "compare-shapes") {
    const row = catalogue.placedRow?.(parsed.id);
    if (row === undefined || !Number.isSafeInteger(row) || row < 0)
      return { ok: false, rejection: { code: "no_map_position", entity: parsed.id } };
    return { ok: true, command: { type: "compare-shapes", entity: parsed.id, row } };
  }
  return { ok: true, command: { type: "focus", entity: parsed.id } };
}

/** Apply a validated command. Pure: no browser, no renderer, no clock. */
export function reduce(state: ViewState, command: Command): ViewState {
  switch (command.type) {
    case "compare-shapes":
    case "focus":
      return state.focus === command.entity ? state : { ...state, focus: command.entity };
  }
}

/** Validate, then reduce. A rejected command leaves the state exactly as it was. */
export function dispatch(
  state: ViewState,
  input: unknown,
  catalogue: Catalogue,
): { readonly state: ViewState; readonly validation: Validation } {
  const validation = validateCommand(input, catalogue);
  return { state: validation.ok ? reduce(state, validation.command) : state, validation };
}

/** A catalogue of proteins only, which is all a release holds so far. */
export function proteinCatalogue(accessions: { has(accession: string): boolean }): Catalogue {
  return { has: (id) => entityKind(id) === "protein" && accessions.has(id) };
}
