import { describe, expect, it } from "vitest";
import {
  type Catalogue,
  dispatch,
  INITIAL_VIEW,
  proteinCatalogue,
  reduce,
  validateCommand,
} from "./commands.js";
import type { EntityId } from "./ids.js";

const RELEASE: Catalogue = proteinCatalogue(new Set(["P04637", "Q8WZ42"]));
const TP53 = "P04637" as EntityId;

describe("validateCommand", () => {
  it("accepts a focus on a protein the release holds", () => {
    expect(validateCommand({ type: "focus", entity: "P04637" }, RELEASE)).toEqual({
      ok: true,
      command: { type: "focus", entity: TP53 },
    });
  });

  it("rejects a well-formed accession the release does not hold", () => {
    expect(validateCommand({ type: "focus", entity: "P38398" }, RELEASE)).toEqual({
      ok: false,
      rejection: { code: "not_in_release", entity: "P38398" },
    });
  });

  it("rejects an identifier of another kind, which this release cannot hold yet", () => {
    expect(validateCommand({ type: "focus", entity: "go:0006281" }, RELEASE)).toMatchObject({
      ok: false,
      rejection: { code: "not_in_release" },
    });
  });

  it.each([
    ["lower case", "p04637", "malformed"],
    ["a trailing space", "P04637 ", "whitespace"],
    ["nothing", "", "empty"],
    ["a script", "<script>", "malformed"],
  ])("rejects an identifier that is not one: %s", (_, entity, reason) => {
    expect(validateCommand({ type: "focus", entity }, RELEASE)).toMatchObject({
      ok: false,
      rejection: { code: "malformed_identifier", reason },
    });
  });

  it.each([
    ["null", null],
    ["a string", "focus P04637"],
    ["an object without a type", { entity: "P04637" }],
  ])("rejects something that is not a command: %s", (_, input) => {
    expect(validateCommand(input, RELEASE)).toEqual({
      ok: false,
      rejection: { code: "not_a_command" },
    });
  });

  it("rejects a focus that names more than one entity", () => {
    expect(validateCommand({ type: "focus", entity: ["P04637", "Q8WZ42"] }, RELEASE)).toEqual({
      ok: false,
      rejection: { code: "several_entities", count: 2 },
    });
  });

  it("rejects a command type the vocabulary does not have", () => {
    expect(validateCommand({ type: "camera", x: 1 }, RELEASE)).toEqual({
      ok: false,
      rejection: { code: "unknown_type", type: "camera" },
    });
  });
});

describe("reduce and dispatch", () => {
  it("focuses the entity, and returns the same state when nothing changes", () => {
    const focused = reduce(INITIAL_VIEW, { type: "focus", entity: TP53 });
    expect(focused).toEqual({ focus: "P04637", roles: [] });
    expect(reduce(focused, { type: "focus", entity: TP53 })).toBe(focused);
    expect(INITIAL_VIEW).toEqual({ focus: null, roles: [] });
  });

  it("applies nothing when a command is rejected, and returns the rejection", () => {
    const focused = reduce(INITIAL_VIEW, { type: "focus", entity: TP53 });
    const result = dispatch(focused, { type: "focus", entity: "P99999" }, RELEASE);
    expect(result.state).toBe(focused);
    expect(result.validation).toEqual({
      ok: false,
      rejection: { code: "not_in_release", entity: "P99999" },
    });
  });

  it("applies a valid command, a protein without a position included", () => {
    const result = dispatch(INITIAL_VIEW, { type: "focus", entity: "Q8WZ42" }, RELEASE);
    expect(result.validation.ok).toBe(true);
    expect(result.state).toEqual({ focus: "Q8WZ42", roles: [] });
  });
});

describe("compare-shapes", () => {
  const catalogue = { ...RELEASE, placedRow: (id: EntityId) => (id === TP53 ? 19 : undefined) };
  it("resolves the placed row on every invocation, ignoring a supplied row", () => {
    const request = { type: "compare-shapes", entity: "P04637", row: 800 };
    for (let i = 0; i < 2; i++)
      expect(validateCommand(request, catalogue)).toEqual({
        ok: true,
        command: { type: "compare-shapes", entity: TP53, row: 19 },
      });
  });
  it("refuses missing accessions and known proteins without a position", () => {
    expect(validateCommand({ type: "compare-shapes", entity: "P38398" }, catalogue)).toMatchObject({
      ok: false,
      rejection: { code: "not_in_release" },
    });
    expect(validateCommand({ type: "compare-shapes", entity: "Q8WZ42" }, catalogue)).toMatchObject({
      ok: false,
      rejection: { code: "no_map_position" },
    });
  });
});

describe("clear-focus", () => {
  it("lets go of the protein and keeps the filter", () => {
    const state = { focus: TP53, roles: ["enzyme"] };
    expect(dispatch(state, { type: "clear-focus" }, RELEASE).state).toEqual({
      focus: null,
      roles: ["enzyme"],
    });
    expect(reduce(INITIAL_VIEW, { type: "clear-focus" })).toBe(INITIAL_VIEW);
  });
});

describe("roles", () => {
  const catalogue: Catalogue = { ...RELEASE, roles: ["receptor", "immune", "enzyme"] };
  const filter = (roles: unknown) => validateCommand({ type: "filter-roles", roles }, catalogue);

  it("filters to roles in the release's order, each once, and clears", () => {
    const { state } = dispatch(
      { focus: TP53, roles: [] },
      { type: "filter-roles", roles: ["enzyme", "receptor", "enzyme"] },
      catalogue,
    );
    expect(state).toEqual({ focus: TP53, roles: ["receptor", "enzyme"] });
    expect(reduce(state, { type: "filter-roles", roles: ["receptor", "enzyme"] })).toBe(state);
    expect(reduce(state, { type: "clear-filter" })).toEqual({ focus: TP53, roles: [] });
  });

  it("refuses the whole filter when one role is not the release's", () => {
    expect(filter(["enzyme", "kinase"])).toEqual({
      ok: false,
      rejection: { code: "unknown_role", input: "kinase" },
    });
    expect(filter([])).toEqual({ ok: false, rejection: { code: "no_role_named" } });
    expect(filter("enzyme")).toEqual({ ok: false, rejection: { code: "no_role_named" } });
  });

  it("brings out a role in passing, which changes no view state", () => {
    const state = { focus: TP53, roles: ["immune"] };
    const at = (role: unknown) => dispatch(state, { type: "highlight-role", role }, catalogue);
    expect(at("enzyme").validation.ok).toBe(true);
    expect(at("enzyme").state).toBe(state);
    expect(at(null).validation.ok).toBe(true);
    expect(at("kinase").validation).toMatchObject({ rejection: { code: "unknown_role" } });
  });
});
