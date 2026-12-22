from __future__ import annotations

from datetime import date

import pytest

from forge.identity.other_names import OTHER_NAMES, SOURCES, collect
from forge.identity.stage import OTHER_NAMES_STAGE
from forge.ledger import DEFAULT_LEDGER, parse_ledger, read_ledger
from forge.pipeline.arrow import Table, build_table
from forge.pipeline.lock import FORGE_ROOT, read_lock
from forge.pipeline.runner import BuildResult, run_build
from forge.pipeline.stage import CheckContext, CheckOutcome
from forge.stages import STAGES

OWN = {"P1": ("ERBB2", "Receptor tyrosine-protein kinase erbB-2"), "P2": ("PGP", None)}


def test_a_name_keeps_every_source_that_gives_it_and_the_first_ones_spelling() -> None:
    names = collect(
        OWN,
        [
            ("P1", "uniprot_gene", "HER2"),
            ("P1", "uniprot_protein", "Her2"),
            ("P1", "hgnc_alias", "HER2"),
            ("P1", "hgnc_alias", "HER-2"),
        ],
    )
    assert names["P1"] == [
        ("HER2", ["uniprot_gene", "uniprot_protein", "hgnc_alias"]),
        ("HER-2", ["hgnc_alias"]),
    ]
    assert names["P2"] == []


def test_the_proteins_own_symbol_and_name_are_left_out_but_not_their_other_spellings() -> None:
    names = collect(
        OWN,
        [
            ("P2", "uniprot_gene", "pgp"),
            ("P2", "hgnc_alias", "P-GP"),
            ("P1", "uniprot_protein", "receptor tyrosine-protein kinase ERBB-2"),
        ],
    )
    assert names == {"P1": [], "P2": [("P-GP", ["hgnc_alias"])]}


def test_a_final_sigma_is_the_same_letter_as_any_other() -> None:
    assert collect({"P1": (None, None)}, [("P1", "a", "ΔΣ"), ("P1", "b", "δσ")]) == {
        "P1": [("ΔΣ", ["a", "b"])]
    }


@pytest.fixture(scope="module")
def sample(tmp_path_factory: pytest.TempPathFactory) -> BuildResult:
    wanted = {"uniprot", "evidence", "hgnc", "crosswalk", "other_names"}
    return run_build(
        [stage for stage in STAGES if stage.name in wanted],
        lock=read_lock(),
        ledger=parse_ledger(read_ledger(DEFAULT_LEDGER)),
        profile="sample",
        today=date(2026, 12, 2),
        cache_root=tmp_path_factory.mktemp("cache"),
        fetch=None,
        forge_root=FORGE_ROOT,
    )


def _held(table: Table, accession: str) -> dict[str, list[str]]:
    columns = [table.column(c) for c in ("accession", "name", "given_by")]
    return {str(n): list(s) for a, n, s in zip(*columns, strict=True) if a == accession}


def test_p53_is_a_recorded_name_of_tp53_and_says_who_records_it(sample: BuildResult) -> None:
    held = _held(sample.tables["other_names"], "P04637")
    assert held["P53"] == ["uniprot_gene", "hgnc_alias"]


def test_a_parts_name_is_credited_to_the_part_and_not_to_the_protein(sample: BuildResult) -> None:
    parts = sample.tables["part_names"]
    listed = zip(*(parts.column(c) for c in ("accession", "part", "name")), strict=True)
    proteins = sample.tables["proteins"]
    own = {
        str(a): {str(s).lower(), str(n).lower()}
        for a, s, n in zip(
            *(proteins.column(c) for c in ("accession", "gene_symbol", "protein_name")), strict=True
        )
    }
    credited = 0
    for accession, part, name in listed:
        if str(name).lower() in own[str(accession)]:
            continue
        held = {
            n.lower(): s for n, s in _held(sample.tables["other_names"], str(accession)).items()
        }
        wanted = {"cut product": "uniprot_cut_product"}.get(str(part), "uniprot_included_domain")
        assert wanted in held[str(name).lower()]
        credited += 1
    assert credited > 0
    of_parts = {source.id for source in SOURCES if source.of == "part"}
    assert of_parts == {"uniprot_cut_product", "uniprot_included_domain"}


def _checked(sample: BuildResult, table: Table) -> list[CheckOutcome]:
    context = CheckContext({**sample.tables, "other_names": table}, {})
    return [check.run(context) for check in OTHER_NAMES_STAGE.checks]


def test_the_checks_refuse_a_shifted_a_lost_and_a_miscredited_name(sample: BuildResult) -> None:
    table = sample.tables["other_names"]
    columns = {c: table.column(c) for c in OTHER_NAMES.column_names}
    assert all(outcome.passed for outcome in _checked(sample, table))

    accessions = [str(a) for a in columns["accession"]]
    following = dict(zip(sorted(set(accessions)), sorted(set(accessions))[1:], strict=False))
    shifted = [following.get(a, a) for a in accessions]
    spread: dict[str, list[object]] = {
        "accession": [*shifted],
        "name_index": [*range(len(shifted))],
    }
    recorded, _ = _checked(sample, build_table(OTHER_NAMES, {**columns, **spread}))
    assert not recorded.passed

    lost = {c: values[1:] for c, values in columns.items()}
    recorded, _ = _checked(sample, build_table(OTHER_NAMES, lost))
    assert not recorded.passed
    assert recorded.examples[0].endswith("missing")

    given = [["hgnc_previous"], *columns["given_by"][1:]]
    recorded, _ = _checked(sample, build_table(OTHER_NAMES, {**columns, "given_by": given}))
    assert not recorded.passed

    # A part's name passed off as the protein's own.
    own = [["uniprot_protein"] if s == ["uniprot_cut_product"] else s for s in columns["given_by"]]
    assert own != columns["given_by"]
    recorded, _ = _checked(sample, build_table(OTHER_NAMES, {**columns, "given_by": own}))
    assert not recorded.passed
