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

  it("puts a shorter symbol first within a rank, whatever the accession", () => {
    const records = [
      protein("O14683", "TP53I11", "Tumor protein p53-inducible protein 11"),
      protein("P04637", "TP53", "Cellular tumor antigen p53"),
    ];
    const find = createProteinSearch(records).find;
    expect(find("TP5").rows).toEqual([1, 0]);
    expect(find("tumor").rows).toEqual([1, 0]);
    expect(find("TP53I11").rows).toEqual([0]);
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
    expect(search.find("   ")).toEqual({ rows: [], foundBy: [], total: 0 });
    const limited = search.find("protein", 2);
    expect(limited.rows).toHaveLength(2);
    expect(limited.total).toBe(5);
  });
});

describe("createProteinSearch with other names", () => {
  const SOURCES = [
    { bit: 1, id: "uniprot_gene", label: "UniProt gene name" },
    { bit: 2, id: "uniprot_protein", label: "UniProt protein name" },
    { bit: 4, id: "hgnc_symbol", label: "HGNC approved symbol" },
    { bit: 8, id: "hgnc_alias", label: "HGNC alias" },
    { bit: 16, id: "hgnc_previous", label: "HGNC previous symbol" },
  ];
  // Names and sources as the pinned UniProt and HGNC files give them, a few per protein.
  const RECORDS: [ProteinRecord, (string | number)[]][] = [
    [protein("A6NDG6", "PGP", "Phosphoglycolate phosphatase"), ["AUM", 10, "G3PP", 10]],
    [protein("P01375", "TNF", "Tumor necrosis factor"), ["TNFA", 17, "TNF-alpha", 10, "DIF", 8]],
    [
      protein("P04626", "ERBB2", "Receptor tyrosine-protein kinase erbB-2"),
      ["HER2", 9, "NEU", 9, "CD340", 10],
    ],
    [
      protein("P08183", "ABCB1", "ATP-dependent translocase ABCB1"),
      ["MDR1", 17, "PGY1", 25, "P-gp", 8],
    ],
    [protein("P18621", "RPL17", "Large ribosomal subunit protein uL22"), ["PD-1", 2, "L17", 8]],
    [protein("P46108", "CRK", "Adapter molecule crk"), ["Proto-oncogene c-Crk", 2, "p38", 2]],
    [
      protein("Q15116", "PDCD1", "Programmed cell death protein 1"),
      ["PD1", 9, "Protein PD-1", 2, "hPD-1", 2, "CD279", 10, "PD-1", 8],
    ],
    [
      protein("Q16539", "MAPK14", "Mitogen-activated protein kinase 14"),
      ["MAP kinase p38 alpha", 2, "p38alpha", 8, "p38", 8],
    ],
    [
      protein("Q9UM82", "SPATA2", "Spermatogenesis-associated protein 2"),
      ["PD1", 9, "PPP1R145", 8],
    ],
  ];
  const records = RECORDS.map(([p]) => p);
  const search = createProteinSearch(records, {
    names: RECORDS.map(([, n]) => n),
    sources: SOURCES,
  });
  const symbols = (q: string) => search.find(q).rows.map((r) => records[r]?.geneSymbol);

  it("finds a protein by another name and says which, and who gives it", () => {
    const found = search.find("her2");
    expect(found.rows.map((r) => records[r]?.geneSymbol)).toEqual(["ERBB2"]);
    expect(found.foundBy).toEqual([{ name: "HER2", sources: ["UniProt gene name", "HGNC alias"] }]);
  });

  it("says nothing of other names when the protein's own symbol or name matched", () => {
    expect(search.find("ERBB2").foundBy).toEqual([null]);
    expect(search.find("tumor necrosis").foundBy).toEqual([null]);
  });

  it("lists every protein that carries a shared name", () => {
    expect(symbols("p38")).toEqual(["MAPK14", "CRK"]);
    expect(symbols("PD-1")).toEqual(["PDCD1", "RPL17", "SPATA2"]);
    expect(search.find("p38", 1)).toMatchObject({ total: 2 });
  });

  it("takes a name as typed before the same letters without their hyphen", () => {
    expect(symbols("P-gp")).toEqual(["ABCB1", "PGP"]);
    expect(symbols("PGP")).toEqual(["PGP", "ABCB1"]);
  });

  it("reads Greek letters as their names", () => {
    expect(symbols("TNF-α")).toEqual(["TNF"]);
    expect(symbols("TNF α")).toEqual(["TNF"]);
    expect(search.find("TNF-α").foundBy).toEqual(search.find("TNF-alpha").foundBy);
  });

  it("keeps a symbol that starts with the query before another name that does", () => {
    // PDCD1 by its symbol, SPATA2 only by "PD1".
    expect(symbols("pd")).toEqual(["PDCD1", "RPL17", "SPATA2"]);
    expect(search.find("pd").foundBy.map((f) => f?.name)).toEqual([undefined, "PD-1", "PD1"]);
  });

  it("finds the same proteins as before by symbol, accession and name without them", () => {
    const without = createProteinSearch(records);
    expect(without.find("HER2")).toEqual({ rows: [], foundBy: [], total: 0 });
    for (const q of ["erbb2", "P04626", "Tumor necrosis factor"])
      expect(without.find(q).rows).toEqual(search.find(q).rows);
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
