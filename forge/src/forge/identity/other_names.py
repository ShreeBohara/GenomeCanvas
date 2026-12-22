"""The other names each protein is known by, with the pinned source that gives each one.

A reader types HER2, PD-L1 or p53; the approved symbols are ERBB2, CD274 and TP53. UniProt
and HGNC record the names in use, so none is written into the code: a name is here because
a pinned file says it, and it says which.

Some names are for a part of the protein: KNG1 is cut to give bradykinin, and CAD includes
an aspartate carbamoyltransferase. They are here so that a reader who types one finds the
protein that holds it, under sources whose `of` is "part", because the protein itself is not
called that.

Left out are names that would find nothing new: those equal to the protein's own symbol or
recommended name except in capitals. Names that differ only in capitals are one name, in the
spelling of the first source in `SOURCES` that gives it. Names that differ in hyphens or
spaces stay apart, because the difference can decide which protein is meant: "P-gp" is
ABCB1 and "PGP" is another protein's symbol.
"""

from __future__ import annotations

from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass
from typing import Final

from forge.pipeline import sql
from forge.pipeline.arrow import Table, build_table
from forge.pipeline.schema import Column, TableSchema


@dataclass(frozen=True, slots=True)
class NameSource:
    id: str
    label: str
    source: str
    what: str
    # What the name is for: the whole "protein", or only a "part" of it.
    of: str = "protein"


# In the order that decides a name's spelling and its place in the list.
SOURCES: Final[tuple[NameSource, ...]] = (
    NameSource(
        "uniprot_gene",
        "UniProt gene name",
        "uniprot",
        "A synonym, ORF name or further gene that UniProt records for the protein.",
    ),
    NameSource(
        "uniprot_protein",
        "UniProt protein name",
        "uniprot",
        "A full or short name of the protein that UniProt records besides its recommended name.",
    ),
    NameSource(
        "hgnc_symbol",
        "HGNC approved symbol",
        "hgnc",
        "HGNC's approved symbol for the gene, where UniProt shows another.",
    ),
    NameSource("hgnc_alias", "HGNC alias", "hgnc", "Another symbol in use for the gene."),
    NameSource("hgnc_previous", "HGNC previous symbol", "hgnc", "A symbol the gene had before."),
    NameSource(
        "uniprot_cut_product",
        "UniProt cut product",
        "uniprot",
        "A name of a chain or peptide the protein is cut into, not of the protein.",
        of="part",
    ),
    NameSource(
        "uniprot_included_domain",
        "UniProt included domain",
        "uniprot",
        "A name of a domain the protein includes, most often an enzyme, not of the protein.",
        of="part",
    ),
)

# By the word the table part_names uses for each kind of part.
_PART_SOURCES: Final = {
    "cut product": "uniprot_cut_product",
    "included domain": "uniprot_included_domain",
}

OTHER_NAMES: Final = TableSchema(
    name="other_names",
    description="Names a protein or its gene is known by besides its symbol and its "
    "recommended name, and names of the parts it is cut into or includes, for search.",
    sources=("uniprot", "hgnc"),
    key=("accession", "name_index"),
    columns=(
        Column("accession", "string", "The protein's primary UniProtKB accession.", "identifier"),
        Column("name_index", "int32", "Order of the name within the protein, from 0.", "pipeline"),
        Column("name", "string", "The name, spelled as the first source gives it.", "curated"),
        Column(
            "given_by",
            "list<string>",
            "Which pinned records give the name, ignoring capitals: uniprot_gene (gene synonyms, "
            "ORF names and further genes), uniprot_protein (other full and short names), "
            "hgnc_symbol (approved symbol where UniProt's differs), hgnc_alias, hgnc_previous; "
            "and, for a part and not the protein, uniprot_cut_product and "
            "uniprot_included_domain.",
            "curated",
        ),
    ),
)

# HGNC's words for a gene are used only where HGNC says the gene encodes the protein, or
# where the crosswalk settled on that one gene. A gene the two sources disagree on lends no name.
_HGNC_GENES: Final = """
    select c.accession, h.symbol, h.alias_symbols, h.previous_symbols
    from (select accession, hgnc_id as chosen, unnest(hgnc_candidates) as candidate from c) c
    join h on h.hgnc_id = c.candidate
    where c.chosen = c.candidate or list_contains(h.uniprot_ids, c.accession)
    order by c.accession, c.candidate
"""


def same_letters(name: str) -> str:
    """The name in small letters, letter by letter, so that no letter depends on the next."""
    return "".join(letter.lower() for letter in name)


def _strings(value: object) -> list[str]:
    if not isinstance(value, list):
        raise TypeError(f"expected a list, got {value!r}")
    return [str(v) for v in value]


def _given(
    proteins: Table, gene_names: Table, part_names: Table, crosswalk: Table, hgnc_genes: Table
) -> Iterator[tuple[str, str, str]]:
    """Every (accession, source, name) the pinned files record, in the order of `SOURCES`."""
    for accession, name in sql.rows(
        {"g": gene_names},
        "select accession, name from g order by accession, gene_index, name_index",
    ):
        yield str(accession), "uniprot_gene", str(name)
    for accession, names in sql.rows(
        {"p": proteins}, "select accession, alternative_names from p order by accession"
    ):
        for name in _strings(names):
            yield str(accession), "uniprot_protein", name
    genes = sql.rows({"c": crosswalk, "h": hgnc_genes}, _HGNC_GENES)
    for accession, symbol, _, _ in genes:
        yield str(accession), "hgnc_symbol", str(symbol)
    for accession, _, aliases, _ in genes:
        for name in _strings(aliases):
            yield str(accession), "hgnc_alias", name
    for accession, _, _, previous in genes:
        for name in _strings(previous):
            yield str(accession), "hgnc_previous", name
    parts = sql.rows(
        {"n": part_names}, "select accession, part, name from n order by accession, ordinal"
    )
    for kind, source in _PART_SOURCES.items():
        for accession, part, name in parts:
            if part == kind:
                yield str(accession), source, str(name)


def collect(
    own: Mapping[str, tuple[str | None, str | None]], given: Iterable[tuple[str, str, str]]
) -> dict[str, list[tuple[str, list[str]]]]:
    """Each protein's other names with their sources. `own` holds its symbol and its name."""
    shown = {a: {same_letters(n) for n in names if n is not None} for a, names in own.items()}
    found: dict[str, dict[str, tuple[str, list[str]]]] = {a: {} for a in own}
    for accession, source, name in given:
        key = same_letters(name)
        if key in shown[accession]:
            continue
        _, sources = found[accession].setdefault(key, (name, []))
        if source not in sources:
            sources.append(source)
    return {a: list(names.values()) for a, names in found.items()}


def build_other_names(
    proteins: Table, gene_names: Table, part_names: Table, crosswalk: Table, hgnc_genes: Table
) -> tuple[Table, dict[str, object]]:
    own = {
        str(a): (None if s is None else str(s), None if n is None else str(n))
        for a, s, n in sql.rows(
            {"p": proteins}, "select accession, gene_symbol, protein_name from p order by accession"
        )
    }
    names = collect(own, _given(proteins, gene_names, part_names, crosswalk, hgnc_genes))
    rows = [(a, i, n, s) for a, found in names.items() for i, (n, s) in enumerate(found)]
    table = build_table(
        OTHER_NAMES,
        {
            "accession": [r[0] for r in rows],
            "name_index": [r[1] for r in rows],
            "name": [r[2] for r in rows],
            "given_by": [r[3] for r in rows],
        },
    )
    carriers: dict[str, set[str]] = {}
    for accession, _, name, _ in rows:
        carriers.setdefault(same_letters(name), set()).add(accession)
    report: dict[str, object] = {
        "names": len(rows),
        "proteins_without_one": sum(1 for found in names.values() if not found),
        "shared_by_several_proteins": sum(1 for held in carriers.values() if len(held) > 1),
        "by_source": {s.id: sum(1 for r in rows if s.id in r[3]) for s in SOURCES},
    }
    return table, report
