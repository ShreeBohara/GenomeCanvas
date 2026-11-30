import type { UniProtAccession } from "@genomecanvas/protocol";
import { describe, expect, it } from "vitest";
import { formatProbability } from "./format.js";
import type { ProteinRecord } from "./proteins.js";
import { createProteinSearch } from "./search.js";

function protein(accession: string, geneSymbol: string | null, name: string | null): ProteinRecord {
  return {
    accession: accession as UniProtAccession,
    geneSymbol,
    name,
    category: 0,
    annotationScore: 3,
    length: 100,
    group: 0,
  };
}

const PROTEINS = [
  protein("O15350", "TP73", "Tumor protein p73"),
  protein("P04637", "TP53", "Cellular tumor antigen p53"),
  protein("P38398", "BRCA1", "Breast cancer type 1 susceptibility protein"),
  protein("Q12888", "TP53BP1", "TP53-binding protein 1"),
  protein("Q8WZ42", "TTN", "Titin"),
  protein("Q9XXX1", null, "Protein with no gene symbol"),
  protein("P01344", "IGF2", "Insulin-like growth factor II"),
  protein("Q9XXX2", "INSIG1", "Insulin-induced gene 1 protein"),
  protein("P01308", "INS", "Insulin"),
];

describe("createProteinSearch", () => {
  const search = createProteinSearch(PROTEINS);
  const symbols = (q: string) => search.find(q).rows.map((r) => PROTEINS[r]?.geneSymbol ?? null);

  it("puts an exact gene symbol first, then symbols that start with the query", () => {
    expect(symbols("tp53")).toEqual(["TP53", "TP53BP1"]);
  });

  it("finds a protein by its accession, whatever the case", () => {
    expect(symbols("q8wz42")).toEqual(["TTN"]);
  });

  it("finds a word at the start of any word of the name before a match inside a word", () => {
    expect(symbols("titin")).toEqual(["TTN"]);
    expect(symbols("tumor")).toEqual(["TP73", "TP53"]);
    // A word of a name ("p53") before a match inside a word ("tp53-binding").
    expect(symbols("p53")).toEqual(["TP53", "TP53BP1"]);
  });

  it("finds p53 before an inducible protein with an earlier accession", () => {
    const records = [
      protein("O14683", "TP53I11", "Tumor protein p53-inducible protein 11"),
      protein("P04637", "TP53", "Cellular tumor antigen p53"),
      protein("Q12888", "TP53BP1", "TP53-binding protein 1"),
    ];
    const find = createProteinSearch(records).find;
    expect(find("p53")).toEqual({ rows: [1, 0, 2], total: 3 });
    expect(find("TP53I11")).toEqual({ rows: [0], total: 1 });
    expect(find("p04637")).toEqual({ rows: [1], total: 1 });
  });

  it("requires the verified accession and primary gene symbol for the p53 alias", () => {
    const records = [
      protein("O14683", "TP53I11", "Tumor protein p53-inducible protein 11"),
      protein("P04637", "TEST", "Protein with a changed gene symbol"),
      protein("Q12888", "TP53", "Protein with the same gene symbol"),
    ];
    expect(createProteinSearch(records).find("p53")).toEqual({ rows: [0], total: 1 });
  });

  it("ranks an exact primary gene symbol before an exact alias", () => {
    const records = [
      protein("P04637", "TP53", "Cellular tumor antigen p53"),
      protein("Q12888", "P53", "A protein with an exact primary symbol"),
    ];
    expect(createProteinSearch(records).find("p53")).toEqual({ rows: [1, 0], total: 2 });
  });

  it("puts a protein whose whole name is the query right after an exact symbol", () => {
    // INS is last in row order and still first: its whole name is the query.
    expect(symbols("insulin")).toEqual(["INS", "IGF2", "INSIG1"]);
    expect(symbols("Titin")).toEqual(["TTN"]);
    // An exact symbol still comes first: "ins" is no protein's whole name here.
    expect(symbols("ins")[0]).toBe("INS");
  });

  it("finds proteins that have no gene symbol by name", () => {
    expect(search.find("no gene symbol").rows).toEqual([5]);
  });

  it("returns nothing for an empty query and reports the total before the limit", () => {
    expect(search.find("   ")).toEqual({ rows: [], total: 0 });
    const limited = search.find("protein", 2);
    expect(limited.rows).toHaveLength(2);
    expect(limited.total).toBe(5);
  });
});

describe("formatProbability", () => {
  it("never shows a value stored as 0 as zero", () => {
    expect(formatProbability(0)).toBe("below 1e-300");
  });

  it("writes small values in exponent form and others with two significant digits", () => {
    expect(formatProbability(2.34e-15)).toBe("2.3e-15");
    expect(formatProbability(0.0123)).toBe("0.012");
    expect(formatProbability(1)).toBe("1.0");
  });
});
