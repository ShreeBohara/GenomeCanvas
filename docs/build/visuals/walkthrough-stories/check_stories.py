"""Check every claim of the walkthrough stories against the full edition's tables.

Run from the repository root, with the full edition built:

    cd forge && uv run --frozen python ../docs/build/visuals/walkthrough-stories/check_stories.py

It recomputes each number from `build/tables/full/`, compares it with the number
written here by hand, and prints both. Then it reads the report: every sentence
quoted from UniProt must stand word for word in that protein's record, every
accession and every address must exist in the release, and every number in the
stories must be one this script printed or one a paper gives. Exit code 1 when
anything differs.

    --tables DIR   read other tables, to see a changed input fail
    --dois         also ask doi.org whether each DOI resolves (needs a network)
"""

import argparse
import json
import math
import re
import statistics
import sys
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import numpy as np
import pyarrow.parquet as pq

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
REPORT = ROOT / "docs/build/reports/walkthrough-stories.md"
MANIFEST = ROOT / "build/release/atlas-full/manifest.json"

FAMILY_GH22 = "Belongs to the glycosyl hydrolase 22 family"
FAMILY_GRH = "Belongs to the grh/CP2 family"
FAMILY_P53 = "Belongs to the p53 family"
FAMILY_GLOBIN = "Belongs to the globin family"
FAMILY_CLASS_B = "Belongs to the G protein-coupled receptor 2 family"
FAMILY_GLUCAGON = "Belongs to the glucagon family"
FAMILY_ENVELOPE = "retroviral envelope protein family"
DUBIOUS_PROTEIN = re.compile(r"\bProduct(ion)? of a dubious (CDS|gene) prediction")

# Numbers the stories take from a paper, not from the tables.
FROM_PAPERS = {
    "10": "Ming 2018: percent identity of the DNA-binding domains of GRHL1 and p53",
    "2.2": "Ming 2018: distance in angstroms between the matched backbones",
    "40": "Qasba 1997: percent identity of alpha-lactalbumin and lysozyme C",
    "300": "Qasba 1997: lower end of the date of the gene's doubling, million years",
    "400": "Qasba 1997: upper end of the same date",
    "16": "Blaise 2003: envelope genes tested",
}


class Tables:
    """The tables a claim can rest on, keyed the way the claims ask for them."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.proteins = {r["accession"]: r for r in self.read("proteins")}
        self.places = {r["accession"]: r for r in self.read("map_positions")}
        self.groups = {r["group"]: r for r in self.read("groups")}
        self.roles = {r["accession"]: r["class_label"] for r in self.read("colour_classes")}
        self.coverage = {r["accession"]: r for r in self.read("embedding_coverage")}
        self.sequences = {r["accession"]: r["sequence"] for r in self.read("sequences")}
        self.closest: dict[str, list[tuple[str, float]]] = defaultdict(list)
        for r in sorted(self.read("closest_proteins"), key=lambda r: (r["accession"], r["rank"])):
            self.closest[r["accession"]].append((r["closest"], r["similarity"]))
        self.comments: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for r in self.read("comments", ["accession", "type", "text"]):
            self.comments[r["accession"]].append(r)
        self.features: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for r in self.read("features", ["accession", "type", "description", "begin", "end"]):
            self.features[r["accession"]].append(r)
        self.keywords: dict[str, set[str]] = defaultdict(set)
        for r in self.read("keywords", ["accession", "keyword"]):
            self.keywords[r["accession"]].add(r["keyword"])
        self.by_symbol: dict[str, str] = {}
        for accession, r in sorted(self.proteins.items()):
            self.by_symbol.setdefault(r["gene_symbol"], accession)
        self.placed = [a for a, r in self.places.items() if r["placed"]]
        self.xy = np.array([[self.places[a]["x"], self.places[a]["y"]] for a in self.placed])

    def read(self, name: str, columns: list[str] | None = None) -> list[dict[str, Any]]:
        files = sorted(self.folder.glob(f"{name}.*.parquet"))
        if len(files) != 1:
            raise SystemExit(f"Expected one {name} table in {self.folder}, found {len(files)}.")
        rows: list[dict[str, Any]] = pq.read_table(files[0], columns=columns).to_pylist()
        return rows

    def id(self, symbol: str) -> str:
        return self.by_symbol[symbol]

    def symbol(self, accession: str) -> str:
        return str(self.proteins[accession]["gene_symbol"] or accession)

    def ten(self, symbol: str) -> list[str]:
        return [self.symbol(a) for a, _ in self.closest[self.id(symbol)]]

    def similarity(self, one: str, other: str) -> float | None:
        return dict(self.closest[self.id(one)]).get(self.id(other))

    def shown(self, one: str, other: str) -> str:
        """The similarity as the app prints it."""
        return f"{self.similarity(one, other):.2f}"

    def distance(self, one: str, other: str) -> float:
        a, b = self.places[self.id(one)], self.places[self.id(other)]
        return math.hypot(a["x"] - b["x"], a["y"] - b["y"])

    def nearest(self, symbol: str) -> list[str]:
        """Every other placed protein, the nearest dot first."""
        own = self.id(symbol)
        place = self.places[own]
        away = np.hypot(self.xy[:, 0] - place["x"], self.xy[:, 1] - place["y"])
        order = np.argsort(away, kind="stable")
        return [self.placed[i] for i in order if self.placed[i] != own]

    def text(self, accession: str, kind: str) -> str:
        return " ".join(c["text"] or "" for c in self.comments[accession] if c["type"] == kind)

    def family(self, line: str) -> list[str]:
        return [a for a in self.proteins if line in self.text(a, "similarity")]

    def has_function(self, accession: str) -> bool:
        return any(c["type"] == "function" for c in self.comments[accession])

    def domain(self, symbol: str, name: str) -> str:
        accession = self.id(symbol)
        spans = [
            (f["begin"], f["end"])
            for f in self.features[accession]
            if f["type"] == "domain" and f["description"] == name
        ]
        if len(spans) != 1:
            raise SystemExit(f"{symbol} has {len(spans)} domains named {name}.")
        return str(self.sequences[accession][spans[0][0] - 1 : spans[0][1]])


def aligned(one: str, other: str) -> list[tuple[int, int]]:
    """Needleman and Wunsch: match 2, mismatch -1, gap -2."""
    rows, columns = len(one), len(other)
    best = [
        [-2 * (i + j) if 0 in (i, j) else 0 for j in range(columns + 1)] for i in range(rows + 1)
    ]
    for i in range(1, rows + 1):
        for j in range(1, columns + 1):
            pair = best[i - 1][j - 1] + (2 if one[i - 1] == other[j - 1] else -1)
            best[i][j] = max(pair, best[i - 1][j] - 2, best[i][j - 1] - 2)
    pairs, i, j = [], rows, columns
    while i and j:
        if best[i][j] == best[i - 1][j - 1] + (2 if one[i - 1] == other[j - 1] else -1):
            i, j = i - 1, j - 1
            pairs.append((i, j))
        elif best[i][j] == best[i - 1][j] - 2:
            i -= 1
        else:
            j -= 1
    return pairs[::-1]


def percent_same(one: str, other: str) -> int:
    pairs = aligned(one, other)
    return round(100 * sum(one[i] == other[j] for i, j in pairs) / len(pairs))


class Ledger:
    def __init__(self) -> None:
        self.failed = 0
        self.printed: set[str] = set()

    def note(self, value: object) -> None:
        self.printed.update(re.findall(r"\d+(?:\.\d+)?", str(value).replace(",", "")))

    def claim(self, name: str, found: object, expected: object) -> None:
        good = found == expected
        self.failed += not good
        self.note(found)
        self.note(name)
        print(
            f"{'ok  ' if good else 'FAIL'} {name}: {found}"
            + ("" if good else f"  (written: {expected})")
        )

    def rule(self, name: str, problems: Iterable[str]) -> None:
        found = list(problems)
        self.failed += len(found)
        print(f"{'FAIL' if found else 'ok  '} {name}" + "".join(f"\n       {p}" for p in found))


def milk(t: Tables, out: Ledger) -> None:
    print("\n# Milk and the germ-killing enzyme")
    family = {t.symbol(a) for a in t.family(FAMILY_GH22)}
    out.claim("proteins in the lysozyme family (GH22)", len(family), 8)
    out.claim(
        "ten closest to LALBA",
        t.ten("LALBA"),
        ["LYZL4", "LYZL2", "LYZL1", "SPACA5", "LYZL6", "LYZ", "CRISP1", "LYG2", "LYG1", "GLIPR1L1"],
    )
    out.claim("of LALBA's ten, in its family", sum(s in family for s in t.ten("LALBA")), 6)
    out.claim(
        "LALBA's 6 nearest dots are the same 6",
        sorted(map(t.symbol, t.nearest("LALBA")[:6])),
        ["LYZ", "LYZL1", "LYZL2", "LYZL4", "LYZL6", "SPACA5"],
    )
    out.claim("role of LALBA", t.roles[t.id("LALBA")], "Other")
    out.claim("role of LYZ", t.roles[t.id("LYZ")], "Enzyme")
    for casein in ("CSN1S1", "CSN2", "CSN3"):
        out.claim(
            f"map distance LALBA to {casein}, whole units",
            round(t.distance("LALBA", casein)),
            {"CSN1S1": 92, "CSN2": 93, "CSN3": 93}[casein],
        )
    out.claim("map distance LALBA to LYZ", round(t.distance("LALBA", "LYZ"), 1), 0.2)
    enzyme = t.domain("LYZ", "C-type lysozyme")
    out.claim(
        "LYZ's active sites",
        [f["begin"] for f in t.features[t.id("LYZ")] if f["type"] == "active site"],
        [53, 71],
    )
    out.claim(
        "LALBA's active sites",
        [f["begin"] for f in t.features[t.id("LALBA")] if f["type"] == "active site"],
        [],
    )
    # The enzyme's domain starts at residue 19.
    for symbol, same, sites in (
        ("LALBA", 39, "TE"),
        ("LYZL1", 48, "ED"),
        ("LYZL2", 48, "ED"),
        ("LYZL4", 40, "EG"),
        ("LYZL6", 45, "ED"),
        ("SPACA5", 44, "EE"),
        ("SPACA3", 52, "TN"),
    ):
        other = t.domain(symbol, "C-type lysozyme")
        at = dict(aligned(enzyme, other))
        out.claim(
            f"percent of aligned residues {symbol} shares with LYZ, domain only",
            percent_same(enzyme, other),
            same,
        )
        out.claim(
            f"{symbol} at LYZ's two active sites", other[at[53 - 19]] + other[at[71 - 19]], sites
        )
    out.claim("SPACA3 among LYZ's ten", "SPACA3" in t.ten("LYZ"), False)
    out.claim("family members among SPACA3's ten", sum(s in family for s in t.ten("SPACA3")), 0)
    out.claim("map distance LYZ to SPACA3, whole units", round(t.distance("LYZ", "SPACA3")), 67)
    out.claim(
        "SPACA3's anchor in the membrane",
        [
            (f["begin"], f["end"])
            for f in t.features[t.id("SPACA3")]
            if f["type"] == "transmembrane region"
        ],
        [(64, 84)],
    )
    out.claim(
        "caseins among LALBA's ten",
        [s for s in t.ten("LALBA") if s.startswith("CSN")],
        [],
    )


def p53(t: Tables, out: Ledger) -> None:
    print("\n# p53's unexpected relatives")
    grh = {t.symbol(a) for a in t.family(FAMILY_GRH)}
    own = {t.symbol(a) for a in t.family(FAMILY_P53)}
    ten = t.ten("TP53")
    out.claim("grainyhead and CP2 proteins in the atlas", len(grh), 6)
    out.claim("p53 family in the atlas", sorted(own), ["TP53", "TP63", "TP73"])
    out.claim(
        "ten closest to TP53",
        ten,
        ["GRHL3", "TP73", "GRHL2", "UBP1", "GRHL1", "TFCP2", "TFCP2L1", "NFATC2", "TP63", "RELA"],
    )
    out.claim("of p53's ten, grainyhead or CP2", sum(s in grh for s in ten), 6)
    out.claim("similarity TP53 to GRHL3", t.similarity("TP53", "GRHL3"), 0.8665)
    out.claim("similarity TP53 to TP73", t.similarity("TP53", "TP73"), 0.8656)
    out.claim(
        "the same two, as the app prints them",
        [t.shown("TP53", "GRHL3"), t.shown("TP53", "TP73")],
        ["0.87", "0.87"],
    )
    near = [t.symbol(a) for a in t.nearest("TP53")]
    out.claim("p53's nearest dot", near[0], "RELA")
    out.claim("TP73 is p53's nearest dot number", near.index("TP73") + 1, 125)
    out.claim("GRHL3 is p53's nearest dot number", near.index("GRHL3") + 1, 2654)
    out.claim(
        "of p53's ten, also among its 10 nearest dots",
        sorted(set(ten) & set(near[:10])),
        ["NFATC2", "RELA"],
    )
    out.claim("map distance TP53 to GRHL3, whole units", round(t.distance("TP53", "GRHL3")), 37)
    out.claim("map distance TP53 to TP73, whole units", round(t.distance("TP53", "TP73")), 6)
    out.claim(
        "p53 family among GRHL3's ten",
        [s for s in t.ten("GRHL3") if s in own],
        ["TP73", "TP53", "TP63"],
    )
    both_ways = {s: [o for o in t.ten(s) if o in own] for s in sorted(grh)}
    out.claim(
        "p53 family among each grainyhead or CP2 protein's ten",
        both_ways,
        {
            "GRHL1": ["TP73", "TP63"],
            "GRHL2": ["TP73", "TP63", "TP53"],
            "GRHL3": ["TP73", "TP53", "TP63"],
            "TFCP2": ["TP73"],
            "TFCP2L1": ["TP73"],
            "UBP1": ["TP73"],
        },
    )
    out.claim("NFAT5 among p53's ten", "NFAT5" in ten, False)
    out.claim("p53 among NFAT5's ten", "TP53" in t.ten("NFAT5"), False)
    out.claim("NFATC2 among NFAT5's ten", "NFATC2" in t.ten("NFAT5"), False)
    out.claim("map distance NFATC2 to NFAT5, whole units", round(t.distance("NFATC2", "NFAT5")), 17)
    out.claim("map distance TP53 to NFATC2", round(t.distance("TP53", "NFATC2"), 1), 1.2)
    # The same kind of domain, by UniProt's own marks, on two of p53's ten and on NFAT5.
    out.claim(
        "proteins of these with a domain UniProt calls RHD",
        [
            s
            for s in ("NFATC2", "RELA", "NFAT5", "TP53", "GRHL1")
            if any(f["type"] == "domain" and f["description"] == "RHD" for f in t.features[t.id(s)])
        ],
        ["NFATC2", "RELA", "NFAT5"],
    )


def unwritten(t: Tables, out: Ledger) -> None:
    print("\n# What nobody has written down")
    silent = {a for a in t.proteins if not t.has_function(a)}
    out.claim("proteins in the atlas", len(t.proteins), 20429)
    out.claim("without a function text", len(silent), 3068)
    out.claim("percent without", round(100 * len(silent) / len(t.proteins)), 15)
    out.claim("AMY2A has a function text", t.id("AMY2A") not in silent, False)
    out.claim("AMY2A: role on the map", t.roles[t.id("AMY2A")], "Enzyme")
    out.claim(
        "AMY2A: kinds of text UniProt does hold on what it does",
        sorted({c["type"] for c in t.comments[t.id("AMY2A")]} & {"catalytic activity", "function"}),
        ["catalytic activity"],
    )
    out.claim("AMY2A's four closest", t.ten("AMY2A")[:4], ["AMY2B", "AMY1B", "AMY1C", "AMY1A"])
    out.claim("AMY2A to AMY1A, as the app prints it", t.shown("AMY2A", "AMY1A"), "1.00")
    chemistry = [a for a in silent if any(c["type"] == "catalytic activity" for c in t.comments[a])]
    out.claim("without a function text, yet with a catalytic activity", len(chemistry), 66)
    cloud = [a for a, p in t.places.items() if p["group"] == 2]
    out.claim("the unnamed group: proteins", len(cloud), 528)
    out.claim("the unnamed group: has a name", t.groups[2]["label"] is not None, False)
    out.claim("the unnamed group: without a function text", sum(a in silent for a in cloud), 432)
    out.claim(
        "percent of that group", round(100 * sum(a in silent for a in cloud) / len(cloud)), 82
    )
    count = Counter(p["group"] for a, p in t.places.items() if a in silent)
    out.claim(
        "the three groups with the most such proteins",
        [(g, n) for g, n in count.most_common(3)],
        [(2, 432), (3, 189), (9, 160)],
    )
    share = {g: count[g] / r["size"] for g, r in t.groups.items()}
    first = sorted(share, key=lambda g: -share[g])[:2]
    out.claim(
        "the two groups with the largest share",
        [(g, t.groups[g]["label"], round(100 * share[g])) for g in first],
        [(127, "PRAME family", 85), (2, None, 82)],
    )
    unsure = {a for a, p in t.proteins.items() if p["protein_existence"] == "uncertain"}
    out.claim("existence uncertain, whole atlas", len(unsure), 510)
    out.claim("existence uncertain, in that group", sum(a in unsure for a in cloud), 240)
    out.claim(
        "percent of that group uncertain",
        round(100 * sum(a in unsure for a in cloud) / len(cloud)),
        45,
    )
    out.claim(
        "median length in that group",
        int(statistics.median(t.proteins[a]["length"] for a in cloud)),
        136,
    )
    out.claim(
        "median length, whole atlas",
        statistics.median(p["length"] for p in t.proteins.values()),
        415,
    )
    out.claim(
        "C3orf62: name",
        t.proteins[t.id("C3orf62")]["protein_name"],
        "Uncharacterized protein C3orf62",
    )
    out.claim("C3orf62: group", t.places[t.id("C3orf62")]["group"], 2)
    out.claim(
        "C3orf62: of its ten closest, with a function text",
        sum(a not in silent for a, _ in t.closest[t.id("C3orf62")]),
        2,
    )
    globins = set(t.family(FAMILY_GLOBIN))
    out.claim("HBQ1 has a function text", t.id("HBQ1") not in silent, False)
    out.claim("globins in the atlas", len(globins), 12)
    out.claim("globins among HBQ1's ten", sum(a in globins for a, _ in t.closest[t.id("HBQ1")]), 10)
    out.claim(
        "of those, with a function text",
        sum(a not in silent for a, _ in t.closest[t.id("HBQ1")]),
        9,
    )
    out.claim(
        "HBQ1: keyword Oxygen transport", "Oxygen transport" in t.keywords[t.id("HBQ1")], True
    )
    helpers = Counter(
        sum(b not in silent for b, _ in t.closest[a]) for a in silent if t.places[a]["placed"]
    )
    out.claim("placed proteins without a function text", sum(helpers.values()), 3047)
    out.claim("all ten closest lack one too", helpers[0], 288)
    out.claim("all ten closest have one", helpers[10], 344)
    vague = [a for a in t.proteins if re.match(r"(Unknown|Not known)", t.text(a, "function"))]
    out.claim("function texts that begin Unknown or Not known", len(vague), 13)
    # Not the bare word: UniProt also calls another protein or a reported interaction dubious.
    dubious = {a for a in t.proteins if DUBIOUS_PROTEIN.search(t.text(a, "caution"))}
    out.claim("UniProt says: product of a dubious prediction, whole atlas", len(dubious), 240)
    out.claim("the same, in the unnamed group", sum(a in dubious for a in cloud), 199)
    out.claim("ST20-AS1: length", t.proteins["Q8NBB2"]["length"], 130)
    out.claim("ST20-AS1: existence", t.proteins["Q8NBB2"]["protein_existence"], "uncertain")


def viruses(t: Tables, out: Ledger) -> None:
    print("\n# The virus genes that help build a placenta")
    family = t.family(FAMILY_ENVELOPE)
    placed = [a for a in family if t.places[a]["placed"]]
    out.claim("envelope proteins in the atlas", len(family), 25)
    out.claim("with a place on the map", len(placed), 16)
    out.claim("without one", len(family) - len(placed), 9)
    out.claim(
        "why",
        sorted({t.coverage[a]["reason_code"] for a in family if a not in placed}),
        ["not_in_gene_set"],
    )
    near = t.nearest("ERVW-1")
    out.claim(
        "syncytin-1's nearest dots that are envelope proteins, before any other",
        next(i for i, a in enumerate(near) if a not in family),
        15,
    )
    own = t.places[t.id("ERVW-1")]
    away = [
        round(math.hypot(t.places[a]["x"] - own["x"], t.places[a]["y"] - own["y"]), 1)
        for a in near[:16]
    ]
    out.claim(
        "map distance to the 14th, the 15th, and the first that is none",
        [away[13], away[14], away[15]],
        [0.1, 0.6, 4.8],
    )
    out.claim(
        "envelope proteins among syncytin-1's ten",
        sum(a in family for a, _ in t.closest[t.id("ERVW-1")]),
        10,
    )
    out.claim("similarity ERVW-1 to ERVFC1", t.similarity("ERVW-1", "ERVFC1"), 0.9723)
    out.claim("the same, as the app prints it", t.shown("ERVW-1", "ERVFC1"), "0.97")
    out.claim("similarity ERVW-1 to ERVFRD-1", t.similarity("ERVW-1", "ERVFRD-1"), 0.9651)
    kept = [
        t.symbol(a) for a in placed if "retained its original fusogenic" in t.text(a, "function")
    ]
    lost = [
        a for a in placed if re.search("has lost its (original )?fusogenic", t.text(a, "function"))
    ]
    out.claim("placed, and UniProt says fusion was kept", sorted(kept), ["ERVFRD-1", "ERVW-1"])
    out.claim("placed, and UniProt says fusion was lost", len(lost), 9)
    out.claim("placed, and UniProt says neither", len(placed) - len(kept) - len(lost), 5)
    group = [a for a, p in t.places.items() if p["group"] == 81]
    out.claim("name of their group", t.groups[81]["label"], "DNA-binding")
    out.claim("proteins in that group", len(group), 99)
    out.claim(
        "of them with the keyword DNA-binding",
        sum("DNA-binding" in t.keywords[a] for a in group),
        35,
    )
    out.claim(
        "envelope proteins with that keyword",
        sum("DNA-binding" in t.keywords[a] for a in family),
        0,
    )
    out.claim("ERVV-1 has a function text", t.has_function(t.id("ERVV-1")), False)
    out.claim(
        "envelope proteins among ERVV-1's ten",
        sum(a in family for a, _ in t.closest[t.id("ERVV-1")]),
        10,
    )


def hormones(t: Tables, out: Ledger) -> None:
    print("\n# One gene, hormones that pull opposite ways")
    parts = {
        f["description"]: (f["begin"], f["end"])
        for f in t.features[t.id("GCG")]
        if f["type"] == "peptide"
    }
    out.claim(
        "glucagon, GLP-1 and GLP-2 in the precursor",
        [parts[p] for p in ("Glucagon", "Glucagon-like peptide 1", "Glucagon-like peptide 2")],
        [(53, 81), (92, 128), (146, 178)],
    )
    out.claim("length of the precursor", t.proteins[t.id("GCG")]["length"], 180)
    class_b = {t.symbol(a) for a in t.family(FAMILY_CLASS_B)}
    glucagon = {t.symbol(a) for a in t.family(FAMILY_GLUCAGON)}
    out.claim(
        "ten closest to GLP1R",
        t.ten("GLP1R"),
        ["VIPR1", "SCTR", "GCGR", "GIPR", "GHRHR", "VIPR2", "CRHR1", "CRHR2", "PTH2R", "ADCYAP1R1"],
    )
    out.claim("receptor family 2 among GLP1R's ten", sum(s in class_b for s in t.ten("GLP1R")), 10)
    out.claim("GLP2R among GLP1R's ten", "GLP2R" in t.ten("GLP1R"), False)
    out.claim(
        "ten closest to GCG",
        t.ten("GCG"),
        ["VIP", "TAC1", "OSTN", "PENK", "NMS", "CALCA", "NPY", "CALCB", "IAPP", "ADCYAP1"],
    )
    out.claim(
        "glucagon family among GCG's ten",
        [s for s in t.ten("GCG") if s in glucagon],
        ["VIP", "ADCYAP1"],
    )
    out.claim("map distance GCG to GLP1R, whole units", round(t.distance("GCG", "GLP1R")), 94)
    out.claim("map distance GCG to GCGR, whole units", round(t.distance("GCG", "GCGR")), 94)
    out.claim("map distance GLP1R to GLP2R", round(t.distance("GLP1R", "GLP2R"), 1), 0.6)
    out.claim("GLP1R among GLP2R's ten", "GLP1R" in t.ten("GLP2R"), True)
    out.claim("GLP1R among GCG's ten", "GLP1R" in t.ten("GCG"), False)
    out.claim("GCG among GLP1R's ten", "GCG" in t.ten("GLP1R"), False)


def others(t: Tables, out: Ledger) -> None:
    print("\n# Candidates not written out")
    globins = set(t.family(FAMILY_GLOBIN))
    out.claim("globins among HBB's ten", sum(a in globins for a, _ in t.closest[t.id("HBB")]), 10)
    out.claim(
        "name of the globins' group",
        t.groups[t.places[t.id("HBB")]["group"]]["label"],
        "Metalloprotease",
    )
    smell = [
        a
        for a, p in t.proteins.items()
        if re.match(r"(Putative )?olfactory receptor", p["protein_name"] or "", re.I)
    ]
    out.claim("smell receptors", len(smell), 432)
    out.claim(
        "groups they fall into",
        sorted(Counter(t.places[a]["group"] for a in smell).values()),
        [33, 57, 62, 280],
    )
    keratins = [
        a
        for a, p in t.proteins.items()
        if "eratin, type" in p["protein_name"] and str(p["gene_symbol"]).startswith("KRT")
    ]
    out.claim("keratins", len(keratins), 54)
    out.claim("groups they fall into", len({t.places[a]["group"] for a in keratins}), 1)
    out.claim("ACE2's closest", t.ten("ACE2")[:3], ["ACE", "NLN", "ANPEP"])
    serpins = set(t.family("Belongs to the serpin family"))
    out.claim("serpins among AGT's ten", sum(a in serpins for a, _ in t.closest[t.id("AGT")]), 10)
    out.claim("insulin's ten", t.ten("INS")[:5], ["INSL3", "RLN3", "INSL5", "AGRP", "CORT"])
    out.claim("IGF1 among insulin's ten", "IGF1" in t.ten("INS"), False)
    out.claim("haptoglobin's two closest", t.ten("HP")[:2], ["HPR", "CFHR4"])
    out.claim(
        "alpha-crystallin to gamma-crystallin, map distance",
        round(t.distance("CRYAA", "CRYGD")),
        116,
    )
    out.claim(
        "red opsin's closest",
        t.ten("OPN1LW")[:5],
        ["OPN1MW", "OPN1MW2", "OPN1MW3", "OPN1SW", "RHO"],
    )


def squash(text: str) -> str:
    return re.sub(r"\s+", " ", text)


def report(t: Tables, out: Ledger) -> None:
    print("\n# The report")
    if not REPORT.exists():
        out.rule("the report exists", ["docs/build/reports/walkthrough-stories.md is missing"])
        return
    text = REPORT.read_text(encoding="utf-8")
    quotes = re.findall(r"“([^”]+)” \(UniProt, ([A-Z0-9]+)\)", squash(text))
    missing = []
    for quote, accession in quotes:
        whole = squash(" ".join(c["text"] or "" for c in t.comments.get(accession, [])))
        if quote.rstrip("…").strip() not in whole:
            missing.append(f"{accession}: {quote[:80]}")
    out.rule(f"{len(quotes)} UniProt sentences stand word for word in their record", missing)
    pattern = r"\b([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})\b"
    accessions = set(re.findall(pattern, text))
    out.rule(
        f"{len(accessions)} accessions exist in the release", sorted(accessions - set(t.proteins))
    )

    mark = json.loads(MANIFEST.read_text(encoding="utf-8"))["files"]["points"]["sha256"][:8]
    roles = {c["id"] for c in json.loads(MANIFEST.read_text(encoding="utf-8"))["categories"]}
    addresses = set(re.findall(r"`(/\??[^`\s]*)`", text))
    wrong = []
    for address in addresses:
        for focus in re.findall(r"focus=([^&]+)", address) + re.findall(r"^/p/([^?]+)", address):
            if focus not in t.proteins:
                wrong.append(f"{address}: no protein {focus}")
        for region in re.findall(r"region=([^&]+)", address):
            if region.split(",")[-1] != mark or len(region.split(",")) != 5:
                wrong.append(f"{address}: not a region of this map")
        wrong += [
            f"{address}: no role {r}"
            for r in re.findall(r"role=([^&]+)", address)
            if r not in roles
        ]
    out.rule(f"{len(addresses)} addresses name proteins, roles and parts of this release", wrong)

    stories = text.split("<!-- stories -->")
    if len(stories) != 3:
        out.rule("the stories stand between two <!-- stories --> marks", ["marks not found"])
        return
    plain = re.sub(
        r"\]\((?:\([^()]*\)|[^()])*\)|`[^`]*`|“[^”]*”|https?://\S+|10\.\d{4,}/\S+", " ", stories[1]
    )
    plain = re.sub(
        r"PubMed \d+|\b(19|20)\d\d(_\d\d)?\b|\bStep \d+|^#+ .*$|^\d+\. ", " ", plain, flags=re.M
    )
    numbers = {
        n.replace(",", "") for n in re.findall(r"(?<![\w.-])\d[\d,]*(?:\.\d+)?(?![\w])", plain)
    }
    unknown = {n for n in numbers if n not in out.printed and n not in FROM_PAPERS}
    out.rule(
        f"{len(numbers)} numbers in the stories come from above or from a named paper",
        sorted(unknown),
    )


def ask(address: str) -> tuple[int, bytes]:
    if not address.startswith(("https://", "http://")):
        raise ValueError(f"not a web address: {address}")
    agent = {"User-Agent": "Mozilla/5.0 (compatible; link-check)"}
    request = urllib.request.Request(address, headers=agent)  # noqa: S310 - checked above
    with urllib.request.urlopen(request, timeout=20) as answer:  # noqa: S310 - checked above
        return answer.status, answer.read()


def resolve(doi: str) -> str:
    """What the publisher answers a script. Raises when doi.org does not know the DOI."""
    values = json.loads(ask(f"https://doi.org/api/handles/{doi}")[1])["values"]
    target = next(v["data"]["value"] for v in values if v["type"] == "URL")
    host = target.split("/")[2]
    try:
        return f"resolves; {host} answers {ask(target)[0]}"
    except urllib.error.HTTPError as error:
        return f"resolves; {host} refuses a script ({error.code})"
    except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
        return f"resolves; {host} gave no answer ({error})"


def dois(out: Ledger) -> None:
    print("\n# DOIs")
    found = sorted(
        set(
            re.findall(
                r"https://doi\.org/(10\.(?:\([^\s()]*\)|[^\s()])+)",
                REPORT.read_text(encoding="utf-8"),
            )
        )
    )
    for doi in found:
        try:
            good, answer = True, resolve(doi)
        except (urllib.error.URLError, TimeoutError, KeyError, StopIteration) as error:
            good, answer = False, repr(error)
        out.failed += not good
        print(f"{'ok  ' if good else 'FAIL'} {doi}: {answer}")


def main() -> int:
    options = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    options.add_argument("--tables", type=Path, default=ROOT / "build/tables/full")
    options.add_argument("--dois", action="store_true")
    chosen = options.parse_args()
    tables, out = Tables(chosen.tables), Ledger()
    for story in (milk, p53, unwritten, viruses, hormones, others):
        story(tables, out)
    report(tables, out)
    if chosen.dois:
        dois(out)
    print(f"\n{'All checks passed.' if not out.failed else f'{out.failed} checks FAILED.'}")
    return 1 if out.failed else 0


if __name__ == "__main__":
    sys.exit(main())
