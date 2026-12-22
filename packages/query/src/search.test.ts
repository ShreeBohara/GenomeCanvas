import type { UniProtAccession } from "@genomecanvas/protocol";
import { describe, expect, it } from "vitest";
import { formatProbability } from "./format.js";
import type { OtherNameSource } from "./other-names.js";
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

const SOURCES: OtherNameSource[] = [
  { bit: 1, id: "uniprot_gene", label: "UniProt gene name", of: "protein" },
  { bit: 2, id: "uniprot_protein", label: "UniProt protein name", of: "protein" },
  { bit: 4, id: "hgnc_symbol", label: "HGNC approved symbol", of: "protein" },
  { bit: 8, id: "hgnc_alias", label: "HGNC alias", of: "protein" },
  { bit: 16, id: "hgnc_previous", label: "HGNC previous symbol", of: "protein" },
  { bit: 32, id: "uniprot_cut_product", label: "UniProt cut product", of: "part" },
  { bit: 64, id: "uniprot_included_domain", label: "UniProt included domain", of: "part" },
];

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
    expect(find("p53").rows).toEqual([1, 0]);
    // Not between ranks: the longer symbol's name begins with the word.
    expect(find("tumor").rows).toEqual([0, 1]);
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
    expect(found.foundBy).toEqual([
      { name: "HER2", sources: ["UniProt gene name", "HGNC alias"], of: "protein" },
    ]);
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

  describe("the names of parts", () => {
    // As UniProt gives them: KNG1 is cut to give bradykinin, CAD includes three enzymes, and
    // the last is a protein of a retrovirus in the genome.
    const PARTS: [ProteinRecord, (string | number)[]][] = [
      [protein("P01042", "KNG1", "Kininogen-1"), ["BDK", 9, "Bradykinin", 32, "Kallidin I", 32]],
      [protein("P01019", "AGT", "Angiotensinogen"), ["Serpin A8", 2, "Angiotensin-2", 32]],
      [protein("P12821", "ACE", "Angiotensin-converting enzyme"), ["DCP1", 9]],
      [protein("P30411", "BDKRB2", "B2 bradykinin receptor"), ["BK-2 receptor", 2]],
      [protein("P27708", "CAD", "Multifunctional protein CAD"), ["Dihydroorotase", 64]],
      [protein("P07204", "THBD", "Thrombomodulin"), ["TM", 10, "CD141", 10]],
      [protein("P60508", "ERVFRD-1", "Syncytin-2"), ["Transmembrane protein", 32, "TM", 32]],
      [protein("Q9UHN6", "TMEM2", "Cell surface hyaluronidase"), []],
      [protein("P01275", "GCG", "Pro-glucagon"), ["GLP-1", 40, "GLP-1(7-37)", 32]],
      [protein("P0C6A0", "ZGLP1", "GATA-type zinc finger protein 1"), ["GLP-1", 10]],
    ];
    const held = PARTS.map(([p]) => p);
    const { find } = createProteinSearch(held, {
      names: PARTS.map(([, n]) => n),
      sources: SOURCES,
    });
    const found = (q: string) => find(q).rows.map((r) => held[r]?.geneSymbol);

    it("finds the protein that holds the part first, and says the name is a part's", () => {
      expect(found("bradykinin")).toEqual(["KNG1", "BDKRB2"]);
      expect(find("bradykinin").foundBy).toEqual([
        { name: "Bradykinin", sources: ["UniProt cut product"], of: "part" },
        null,
      ]);
      expect(find("dihydroorotase").foundBy).toEqual([
        { name: "Dihydroorotase", sources: ["UniProt included domain"], of: "part" },
      ]);
      expect(found("angiotensin")).toEqual(["AGT", "ACE"]);
    });

    it("keeps a part's name below the same name of a protein and symbols that start so", () => {
      expect(found("TM")).toEqual(["THBD", "TMEM2", "ERVFRD-1"]);
    });

    it("puts a whole word of a part's name before a longer word of another name", () => {
      const records = [
        protein("P08473", "MME", "Neprilysin"),
        protein("P01210", "PENK", "Proenkephalin-A"),
      ];
      const names = [
        ["Enkephalinase", 2],
        ["Met-enkephalin", 32],
      ];
      const search = createProteinSearch(records, { names, sources: SOURCES });
      expect(search.find("enkephalin").rows).toEqual([1, 0]);
    });

    it("credits a name that the protein and its part share to the protein's own sources", () => {
      expect(find("GLP-1").foundBy[0]).toEqual({
        name: "GLP-1",
        sources: ["HGNC alias"],
        of: "protein",
      });
      // Both are called GLP-1 by two sources; GCG has more names built on it.
      expect(found("GLP-1")).toEqual(["GCG", "ZGLP1"]);
    });
  });

  it("puts a protein whose symbol is a member of a shared name before the others", () => {
    const carriers: [ProteinRecord, (string | number)[]][] = [
      [
        protein("P63162", "SNRPN", "Small nuclear ribonucleoprotein-associated protein N"),
        ["SMN", 11, "Sm-N", 2],
      ],
      [protein("Q16637", "SMN1", "Survival motor neuron protein"), ["SMN", 1]],
    ];
    const { find } = createProteinSearch(
      carriers.map(([p]) => p),
      { names: carriers.map(([, n]) => n), sources: SOURCES },
    );
    expect(find("SMN").rows).toEqual([1, 0]);
  });
});

describe("the order inside a family", () => {
  const FAMILY = [
    protein("P42768", "WAS", "Actin nucleation-promoting factor WAS"),
    protein("P60709", "ACTB", "Actin, cytoplasmic 1"),
    protein("P68133", "ACTA1", "Actin, alpha skeletal muscle"),
    protein("P12814", "ACTN1", "Alpha-actinin-1"),
    protein("P35609", "ACTN2", "Actinin alpha 2"),
    protein("P0DMV8", "HSPA1A", "Heat shock 70 kDa protein 1A"),
    protein("Q5R3I4", "TTC38", "Tetratricopeptide repeat protein 38"),
    protein("P08123", "COL1A2", "Collagen alpha-2(I) chain"),
    protein("P03956", "MMP1", "Interstitial collagenase"),
    protein("P02452", "COL1A1", "Collagen alpha-1(I) chain"),
    protein("P53420", "COL4A4", "Collagen alpha-4(IV) chain"),
    protein("O43889", "CREB3", "Cyclic AMP-responsive element-binding protein 3"),
    protein("P16220", "CREB1", "Cyclic AMP-responsive element-binding protein 1"),
    protein("P14635", "CCNB1", "G2/mitotic-specific cyclin-B1"),
    protein("P18084", "ITGB5", "Integrin beta-5"),
    protein("O95965", "ITGBL1", "Integrin beta-like protein 1"),
    protein("O75578", "ITGA10", "Integrin alpha-10"),
    protein("O00238", "ILK", "Integrin-linked protein kinase"),
  ];
  const { find } = createProteinSearch(FAMILY, {
    names: FAMILY.map((p) => {
      if (p.geneSymbol === "HSPA1A") return ["HSP70-1", 2];
      return p.geneSymbol === "TTC38" ? ["HSP70 cochaperone", 2] : [];
    }),
    sources: [
      { bit: 1, id: "uniprot_gene", label: "UniProt gene name", of: "protein" },
      { bit: 2, id: "uniprot_protein", label: "UniProt protein name", of: "protein" },
    ],
  });
  const found = (q: string) => find(q).rows.map((r) => FAMILY[r]?.geneSymbol);

  it("puts the members of a family before what only begins with its name", () => {
    expect(found("actin")).toEqual(["ACTB", "ACTA1", "WAS", "ACTN2", "ACTN1"]);
    expect(found("collagen")).toEqual(["COL1A1", "COL1A2", "COL4A4", "MMP1"]);
    // "Integrin beta-like" names something else, however short its symbol.
    expect(found("integrin")).toEqual(["ITGB5", "ITGA10", "ILK", "ITGBL1"]);
  });

  it("puts a name that is the query and a number before a name that mentions it", () => {
    expect(found("HSP70")).toEqual(["HSPA1A", "TTC38"]);
  });

  it("reads the numbers in symbols of one length as numbers", () => {
    expect(found("CREB")).toEqual(["CREB1", "CREB3"]);
  });

  it("finds a word that the record spaces differently", () => {
    expect(found("cyclinB1")).toEqual(["CCNB1"]);
  });
});

describe("several words that a name has apart or in another order", () => {
  const HELD: [ProteinRecord, (string | number)[]][] = [
    [protein("Q9UBS5", "GABBR1", "Gamma-aminobutyric acid type B receptor subunit 1"), []],
    [
      protein("P14867", "GABRA1", "Gamma-aminobutyric acid receptor subunit alpha-1"),
      ["GABA(A) receptor subunit alpha-1", 2],
    ],
    [protein("P35367", "HRH1", "Histamine H1 receptor"), []],
    [protein("Q9XXX3", "HX", "Histaminergic X receptor"), []],
    // One name has "histamine" and another "receptor"; no name has both.
    [protein("P19113", "HDC", "Histidine decarboxylase"), ["Histamine maker", 2, "Receptor X", 2]],
    [protein("P53420", "COL4A4", "Collagen alpha-4(IV) chain"), []],
    [protein("P12107", "COL11A1", "Collagen alpha-1(XI) chain"), ["Ivory collagen", 2]],
    [protein("P17612", "PRKACA", "cAMP-dependent protein kinase A catalytic subunit"), []],
    [protein("Q9Y243", "AKT3", "Protein activated by kinase"), []],
    [protein("P35462", "DRD3", "D(3) dopamine receptor"), []],
    [protein("P01042", "KNG1", "Kininogen-1"), ["Kininogen-1 heavy chain", 32]],
  ];
  const { find } = createProteinSearch(
    HELD.map(([p]) => p),
    { names: HELD.map(([, n]) => n), sources: SOURCES },
  );
  const found = (q: string) => find(q).rows.map((r) => HELD[r]?.[0].geneSymbol);

  it("finds a name with another word between them, and shows which name it is", () => {
    expect(found("GABA receptor")).toEqual(["GABRA1"]);
    expect(find("GABA receptor").foundBy).toEqual([
      {
        name: "GABA(A) receptor subunit alpha-1",
        sources: ["UniProt protein name"],
        of: "protein",
      },
    ]);
    expect(find("kininogen chain").foundBy[0]?.of).toBe("part");
  });

  it("finds them in any order, but only within one name", () => {
    expect(found("receptor histamine")).not.toContain("HDC");
    expect(found("receptor histamine")[0]).toBe("HRH1");
  });

  it("puts whole words before the start of longer ones", () => {
    expect(found("receptor histamine")).toEqual(["HRH1", "HX"]);
    expect(found("receptor histamin")).toEqual(["HX", "HRH1"]);
  });

  it("takes one or two letters only as a word, or before a number", () => {
    expect(found("collagen IV")).toEqual(["COL4A4"]);
    expect(found("collagen ivo")).toEqual(["COL11A1"]);
    expect(found("kinase protein A")).toEqual(["PRKACA"]);
    expect(found("receptor D")).toEqual(["DRD3"]);
    expect(found("c m")).toEqual([]);
  });

  it("takes words joined by a hyphen as one name, which nothing here has", () => {
    expect(found("receptor histamine")).toContain("HRH1");
    expect(found("receptor-histamine")).toEqual([]);
  });
});

describe("one letter", () => {
  it("counts every match, though it only ranks those that can be shown", () => {
    const records = [
      protein("P1", "TTN", "Titin"),
      protein("P2", "ALB", "Transport albumin"),
      protein("P3", "TF", "Serotransferrin"),
      protein("P4", "INS", "Insulin"),
      protein("P5", "GCG", "Glucagon"),
    ];
    const names = [[], [], [], [], ["Tide", 2]];
    const { find } = createProteinSearch(records, { names, sources: SOURCES });
    expect(find("t", 2).rows).toEqual([2, 0]);
    expect(find("t", 2).total).toBe(4);
    expect(find("t").total).toBe(4);
    expect(find("-t", 2).total).toBe(find("-t").total);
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
