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

/** Let go of the focused entity. */
export interface ClearFocusCommand {
  readonly type: "clear-focus";
}

/** Bring out the proteins of these roles, in the release's order and each named once. */
export interface FilterRolesCommand {
  readonly type: "filter-roles";
  readonly roles: readonly string[];
}

/** Show every role alike again. */
export interface ClearFilterCommand {
  readonly type: "clear-filter";
}

/** Bring out one role while a reader points at it, or none. Passing, so it changes no view state. */
export interface HighlightRoleCommand {
  readonly type: "highlight-role";
  readonly role: string | null;
}

export type Command =
  | FocusCommand
  | CompareShapesCommand
  | ClearFocusCommand
  | FilterRolesCommand
  | ClearFilterCommand
  | HighlightRoleCommand;

/** What the commands so far control. */
export interface ViewState {
  readonly focus: EntityId | null;
  /** The roles brought out; empty when every role is shown alike. */
  readonly roles: readonly string[];
}

export const INITIAL_VIEW: ViewState = { focus: null, roles: [] };

/**
 * The release a command is checked against. Only the release knows which
 * identifiers exist, so the vocabulary asks it rather than guessing.
 */
export interface Catalogue {
  has(id: EntityId): boolean;
  placedRow?(id: EntityId): number | undefined;
  /** The ids of the release's roles, in its order. */
  readonly roles?: readonly string[];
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
  | { readonly code: "several_entities"; readonly count: number }
  | { readonly code: "no_role_named" }
  | { readonly code: "unknown_role"; readonly input: string };

export type Validation =
  | { readonly ok: true; readonly command: Command }
  | { readonly ok: false; readonly rejection: Rejection };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownRole(input: unknown): Validation {
  const text = typeof input === "string" ? input.slice(0, 64) : "";
  return { ok: false, rejection: { code: "unknown_role", input: text } };
}

function validateRoles(input: unknown, known: readonly string[]): Validation {
  if (!Array.isArray(input) || input.length === 0)
    return { ok: false, rejection: { code: "no_role_named" } };
  // One unknown role refuses them all: a filter that quietly lost a role would show something else.
  const unknown = input.findIndex((role) => !known.includes(role));
  if (unknown >= 0) return unknownRole(input[unknown]);
  const roles = known.filter((role) => input.includes(role));
  return { ok: true, command: { type: "filter-roles", roles } };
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
  switch (input.type) {
    case "clear-focus":
    case "clear-filter":
      return { ok: true, command: { type: input.type } };
    case "filter-roles":
      return validateRoles(input.roles, catalogue.roles ?? []);
    case "highlight-role": {
      const { role } = input;
      if (role === null) return { ok: true, command: { type: "highlight-role", role } };
      if (typeof role !== "string" || !catalogue.roles?.includes(role)) return unknownRole(role);
      return { ok: true, command: { type: "highlight-role", role } };
    }
    case "focus":
    case "compare-shapes":
      break;
    default:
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
    case "clear-focus":
      return state.focus === null ? state : { ...state, focus: null };
    case "filter-roles":
      return state.roles.length === command.roles.length &&
        state.roles.every((role, i) => role === command.roles[i])
        ? state
        : { ...state, roles: command.roles };
    case "clear-filter":
      return state.roles.length === 0 ? state : { ...state, roles: [] };
    case "highlight-role":
      return state;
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
