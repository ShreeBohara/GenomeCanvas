import type { Group } from "@genomecanvas/query";
import { describe, expect, it } from "vitest";
import { asksFor, findPlaces } from "./find-places.js";

function group(number: number, label: string | null, size: number, term?: string): Group {
  const name = {
    text: label ?? "",
    term: term ?? label ?? "",
    wording: term === undefined ? "as_recorded" : "reworded",
  };
  return {
    group: number,
    size,
    label,
    name: label === null ? null : name,
    point: [0, 0],
    place: null,
    terms: [],
  } as unknown as Group;
}

const groups = [
  group(1, "Zinc-finger", 90),
  group(2, "Transcription", 40),
  group(3, "Transcription regulation", 60),
  group(4, "Nucleus", 300, "RNA polymerase II transcription regulator complex"),
  group(5, null, 500),
];
const roles = [
  { id: "transcription", label: "Gene regulation and DNA binding" },
  { id: "receptor", label: "Receptor" },
];
const labels = (query: string) => findPlaces(query, groups, roles).found.map((p) => p.label);

describe("findPlaces", () => {
  it("puts the whole name first, then names that begin with the query, then the larger region", () => {
    expect(labels("transcription")).toEqual([
      "Transcription",
      "Transcription regulation",
      "Nucleus",
    ]);
    expect(labels("transc")).toEqual(["Transcription regulation", "Transcription", "Nucleus"]);
    expect(labels("regul")).toEqual([
      "Nucleus",
      "Transcription regulation",
      "Gene regulation and DNA binding",
    ]);
  });

  it("puts a role asked for by its whole name before regions that only share a word", () => {
    const regions = [group(1, "Olfactory receptor family", 400)];
    expect(findPlaces("Receptor", regions, roles).found.map((p) => p.kind)).toEqual([
      "role",
      "region",
    ]);
  });

  it("finds a region by the annotation its name was shortened from, and says which", () => {
    expect(findPlaces("polymerase", groups, roles).found).toEqual([
      {
        kind: "region",
        group: 4,
        label: "Nucleus",
        term: "RNA polymerase II transcription regulator complex",
        size: 300,
      },
    ]);
  });

  it("matches the starts of words, in any order, across punctuation and case", () => {
    expect(labels("FINGER zinc")).toEqual(["Zinc-finger"]);
    expect(labels("inger")).toEqual([]);
  });

  it("says when a place is likelier meant than a protein", () => {
    expect(findPlaces("zinc", groups, roles).likely).toBe(true);
    expect(findPlaces("finger", groups, roles).likely).toBe(true);
    expect(findPlaces("fing", groups, roles)).toMatchObject({ likely: false });
    expect(labels("fing")).toEqual(["Zinc-finger"]);
    expect(findPlaces("recep", groups, roles).likely).toBe(true);
  });

  it("waits for three letters, which many symbols begin with", () => {
    expect(labels("zi")).toEqual([]);
    expect(asksFor("Show every protein", "sh")).toBe(false);
    expect(asksFor("Show every protein", "every")).toBe(true);
    expect(asksFor("Show every protein", "p53")).toBe(false);
  });
});
