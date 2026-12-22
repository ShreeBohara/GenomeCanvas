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
    expect(focused).toEqual({ focus: "P04637", roles: [], region: null });
    expect(reduce(focused, { type: "focus", entity: TP53 })).toBe(focused);
    expect(INITIAL_VIEW).toEqual({ focus: null, roles: [], region: null });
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
    expect(result.state).toEqual({ focus: "Q8WZ42", roles: [], region: null });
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
    const state = { focus: TP53, roles: ["enzyme"], region: null };
    expect(dispatch(state, { type: "clear-focus" }, RELEASE).state).toEqual({
      focus: null,
      roles: ["enzyme"],
      region: null,
    });
    expect(reduce(INITIAL_VIEW, { type: "clear-focus" })).toBe(INITIAL_VIEW);
  });
});

describe("roles", () => {
  const catalogue: Catalogue = {
    ...RELEASE,
    roles: ["receptor", "immune", "enzyme"],
  };
  const filter = (roles: unknown) => validateCommand({ type: "filter-roles", roles }, catalogue);

  it("filters to roles in the release's order, each once, and clears", () => {
    const { state } = dispatch(
      { focus: TP53, roles: [], region: null },
      { type: "filter-roles", roles: ["enzyme", "receptor", "enzyme"] },
      catalogue,
    );
    expect(state).toEqual({ focus: TP53, roles: ["receptor", "enzyme"], region: null });
    expect(reduce(state, { type: "filter-roles", roles: ["receptor", "enzyme"] })).toBe(state);
    expect(reduce(state, { type: "clear-filter" })).toEqual({
      focus: TP53,
      roles: [],
      region: null,
    });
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
    const state = { focus: TP53, roles: ["immune"], region: null };
    const at = (role: unknown) => dispatch(state, { type: "highlight-role", role }, catalogue);
    expect(at("enzyme").validation.ok).toBe(true);
    expect(at("enzyme").state).toBe(state);
    expect(at(null).validation.ok).toBe(true);
    expect(at("kinase").validation).toMatchObject({ rejection: { code: "unknown_role" } });
  });
});

describe("regions of the map", () => {
  const extent = { x: 0, y: 0, width: 100, height: 80 };
  const cytokines = { x: 30, y: 20, width: 10, height: 6 };
  const catalogue: Catalogue = {
    ...RELEASE,
    extent,
    regionOfGroup: (group) => (group === 7 ? cytokines : undefined),
  };
  const show = (region: unknown) => validateCommand({ type: "show-region", region }, catalogue);

  it("shows a part of the map, and gives it up when another protein is chosen", () => {
    const region = { x: 12, y: -3, width: 20, height: 15 };
    const { state } = dispatch(
      { focus: TP53, roles: ["enzyme"], region: null },
      { type: "show-region", region },
      catalogue,
    );
    expect(state).toEqual({ focus: TP53, roles: ["enzyme"], region });
    expect(reduce(state, { type: "clear-focus" }).region).toEqual(region);
    expect(dispatch(state, { type: "focus", entity: "Q8WZ42" }, catalogue).state.region).toBeNull();
    expect(reduce(state, { type: "show-all" })).toEqual({
      focus: TP53,
      roles: ["enzyme"],
      region: null,
    });
  });

  it("refuses a region that is no region, or that holds none of the map", () => {
    const refused = { ok: false, rejection: { code: "not_a_region" } };
    for (const region of [
      null,
      "0,0,1,1",
      { x: 0, y: 0, width: 0, height: 5 },
      { x: 0, y: 0, width: 5, height: -5 },
      { x: Number.NaN, y: 0, width: 5, height: 5 },
      { x: 60, y: 0, width: 10, height: 10 },
    ])
      expect(show(region)).toEqual(refused);
    expect(show({ x: 54, y: 0, width: 10, height: 10 }).ok).toBe(true);
  });

  it("refuses a region of a map laid out differently, whose numbers mean another place", () => {
    const region = { x: 0, y: 0, width: 5, height: 5 };
    const of = (layout: string) =>
      validateCommand({ type: "show-region", region, layout }, { ...catalogue, layout: "aaaa" });
    expect(of("aaaa").ok).toBe(true);
    expect(of("bbbb")).toEqual({ ok: false, rejection: { code: "another_layout" } });
  });

  it("finds a group's part of the map in the release, and refuses a group it does not have", () => {
    expect(validateCommand({ type: "show-group", group: 7 }, catalogue)).toEqual({
      ok: true,
      command: { type: "show-region", region: cytokines },
    });
    for (const group of [8, "7", undefined])
      expect(validateCommand({ type: "show-group", group }, catalogue)).toEqual({
        ok: false,
        rejection: { code: "unknown_group" },
      });
  });
});
