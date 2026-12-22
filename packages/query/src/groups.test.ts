import { describe, expect, it } from "vitest";
import { ReleaseError } from "./errors.js";
import { nameKey, parseGroups } from "./groups.js";
import { parseManifest } from "./manifest.js";
import { loadRelease } from "./release.js";
import {
  fakeDocuments,
  fakeFetch,
  fakeRelease,
  groupsVersion0,
  groupsVersion1,
} from "./test-utils.js";

type Json = Record<string, unknown>;

function current(change: (document: Json, group: Json, name: Json) => void = () => {}): Json {
  const document = structuredClone(fakeDocuments().groups) as Json;
  const group = (document.groups as Json[])[0] as Json;
  change(document, group, group.name as Json);
  return document;
}

function refusal(document: unknown, format?: string): string {
  try {
    parseGroups(document, format);
  } catch (error) {
    if (error instanceof ReleaseError && error.code === "groups_invalid") return error.detail;
    throw error;
  }
  throw new Error("expected groups_invalid");
}

describe("parseGroups reading groups/2", () => {
  it("returns each name with its term, its wording and the numbers behind it", () => {
    const [group] = parseGroups(current(), "groups/2");
    expect(group?.label).toBe("DNA damage");
    expect(group?.name).toEqual({
      text: "DNA damage",
      wording: "verbatim",
      term: "DNA damage",
      termId: "KW-0227",
      source: "keyword",
      rank: 2,
      count: 2,
      fold: 40,
      pValue: 0,
      qValue: 0,
      reason: null,
    });
    expect(group?.terms.map((t) => [t.term, t.broad, t.namesGroup])).toEqual([
      ["Phosphoprotein", true, null],
      ["DNA damage", false, 0],
    ]);
  });

  it("stands each name on the protein the edition chose", () => {
    const [group] = parseGroups(current());
    expect(group?.point).toEqual([1.5, -2]);
    expect(group?.place).toEqual({ accession: "P04637", nearest: 2, own: 2 });
  });

  it("keeps the vocabulary's words and the reason beside a reworded name", () => {
    const document = current((_, group, name) => {
      const term = "DNA-binding transcription factor activity, RNA polymerase II-specific";
      Object.assign(name, { term, term_id: "GO:0000981", source: "go", wording: "reworded" });
      name.text = group.label = "DNA-binding transcription factor activity";
    });
    const name = parseGroups(document)[0]?.name;
    expect(name?.text).toBe("DNA-binding transcription factor activity");
    expect(name?.term).toBe(
      "DNA-binding transcription factor activity, RNA polymerase II-specific",
    );
    expect(name?.reason).toBe("drops the qualifier after the comma");
  });

  it("reads a capitalised name and an unnamed group", () => {
    const document = current((document, group, name) => {
      Object.assign(name, { term: "dNA damage", wording: "capitalised" });
      const unnamed = { ...structuredClone(group), group: 1, label: null, name: null };
      (document.groups as Json[]).push(unnamed);
    });
    const [named, unnamed] = parseGroups(document);
    expect(named?.name?.wording).toBe("capitalised");
    expect(unnamed?.label).toBeNull();
    expect(unnamed?.name).toBeNull();
  });

  it.each<[string, (document: Json, group: Json, name: Json) => void, string]>([
    [
      "a name that is a broad term",
      (_, group, name) => {
        Object.assign(name, { term: "Phosphoprotein", term_id: "KW-0597", text: "Phosphoprotein" });
        group.label = "Phosphoprotein";
      },
      "broad term",
    ],
    [
      "two groups under one name, whatever the case and hyphens",
      (document, group) => {
        const twin = structuredClone(group);
        Object.assign(twin, { group: 1, label: "DNA-Damage" });
        Object.assign(twin.name as Json, { term: "DNA-Damage", text: "DNA-Damage" });
        (document.groups as Json[]).push(twin);
      },
      "groups 0 and 1 share a name",
    ],
    [
      "a name fewer than a fifth of the members carry",
      (_, group) => {
        group.size = 11;
      },
      "too few of its members",
    ],
    ["a label that is not the name", (_, group) => (group.label = "DNA repair"), "is not its name"],
    ["a label with no name", (_, group) => (group.name = null), "a label and no name"],
    [
      "a capitalised name that changes more than the first letter",
      (_, __, name) => Object.assign(name, { term: "dna damage", wording: "capitalised" }),
      "does not follow",
    ],
    [
      "a reworded name the rule does not list",
      (_, __, name) => Object.assign(name, { wording: "reworded" }),
      "does not follow",
    ],
    ["an unknown wording", (_, __, name) => (name.wording = "paraphrased"), "wording"],
    ["a term without its identifier", (_, __, name) => delete name.term_id, "term_id"],
    ["a missing rule", (document) => delete document.rule, "rule"],
    ["a group with no place", (_, group) => delete group.place, "place is not an object"],
    ["a place with one coordinate", (_, group) => ((group.place as Json).at = [1]), "[x, y]"],
    ["more of its own than were counted", (_, group) => ((group.place as Json).own = 3), "own"],
  ])("refuses %s", (_, change, detail) => {
    expect(refusal(current(change))).toContain(detail);
  });

  it("compares names as the Forge does: not by case, hyphens or spacing", () => {
    expect(nameKey("RNA-binding")).toBe(nameKey("rna  binding"));
    expect(nameKey("RNA-binding")).not.toBe(nameKey("RNA-bindings"));
  });
});

describe("a group's name in a whole release", () => {
  const load = (change: (group: Json) => void) => {
    const { files } = fakeRelease((d) => change((d.groups.groups as Json[])[0] as Json));
    return loadRelease("https://data.example/r/", { fetch: fakeFetch(files) });
  };

  it.each<[string, Json, string]>([
    ["nobody's position", { at: [0.875, 1] }, "does not stand where P04637 is drawn"],
    ["a protein outside the group", { accession: "Q8WZ42" }, "Q8WZ42, which is not in it"],
    ["a protein the release lacks", { accession: "P00000" }, "P00000, which is not in it"],
  ])("refuses one that stands on %s", async (_, change, detail) => {
    await expect(load((group) => Object.assign(group.place as Json, change))).rejects.toThrow(
      detail,
    );
  });

  it("still opens an older edition, where the name stands on the mean", async () => {
    const { files } = fakeRelease((d) => {
      d.groups = groupsVersion1();
    });
    const release = await loadRelease("https://data.example/old/", { fetch: fakeFetch(files) });
    const group = release.details.groupByNumber.get(0);
    expect(group?.point).toEqual([0.875, 1]);
    expect(group?.place).toBeNull();
    expect(group?.name?.text).toBe("DNA damage");
    expect(group?.terms[0]?.broad).toBe(true);
  });
});

describe("parseGroups reading an older edition's groups/0", () => {
  it("reads the label as a verbatim name with the numbers of the term behind it", () => {
    const [group] = parseGroups(groupsVersion0(), "groups/0");
    expect(group?.label).toBe("DNA damage");
    expect(group?.name).toMatchObject({
      text: "DNA damage",
      wording: "verbatim",
      termId: "KW-0227",
      rank: 1,
      count: 2,
      reason: null,
    });
    expect(group?.terms.map((t) => [t.termId, t.broad, t.namesGroup])).toEqual([
      ["KW-0227", null, null],
    ]);
  });

  it("refuses a label with no term behind it", () => {
    const document = groupsVersion0();
    ((document.groups as Json[])[0] as Json).terms = [];
    expect(refusal(document)).toContain("no term behind it");
  });

  it("loads a whole older release whose manifest declares groups/0", async () => {
    const { files } = fakeRelease((d) => {
      d.groups = groupsVersion0();
    });
    const manifest = parseManifest(
      JSON.parse(new TextDecoder().decode(files.get("manifest.json"))),
    );
    expect(manifest.files.groups.format).toBe("groups/0");
    const release = await loadRelease("https://data.example/old/", { fetch: fakeFetch(files) });
    expect(release.details.groupByNumber.get(0)?.name?.text).toBe("DNA damage");
  });
});

describe("parseGroups and the declared format", () => {
  it("refuses a format it does not know", () => {
    expect(refusal({ ...current(), format: "groups/3" })).toContain("groups/0, groups/1, groups/2");
  });

  it("refuses a document that disagrees with the manifest", () => {
    expect(refusal(groupsVersion0(), "groups/1")).toContain("format is not groups/1");
  });
});
