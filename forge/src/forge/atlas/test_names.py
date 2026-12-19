from __future__ import annotations

import random
import re

from forge.atlas.groups import TermTest
from forge.atlas.names import (
    BROAD_TERMS,
    CAPITALISED,
    REWORDED,
    REWORDINGS,
    VERBATIM,
    GroupName,
    name_groups,
    name_key,
    shown_text,
    unstable,
)
from forge.atlas.terms import Term

SIGNAL = Term("keyword", "KW-0732", "Signal")
MEMBRANE = Term("keyword", "KW-0472", "Membrane")
KINASE = Term("keyword", "KW-0418", "Kinase")
CILIUM = Term("keyword", "KW-0969", "Cilium")
COLLAGEN = Term("keyword", "KW-0176", "Collagen")
MITO_KW = Term("keyword", "KW-0496", "Mitochondrion")
MITO_GO = Term("go", "GO:0005739", "mitochondrion")
RNA_KW = Term("keyword", "KW-0694", "RNA-binding")
RNA_GO = Term("go", "GO:0003723", "RNA binding")


def _test(group: int, term: Term, count: int, size: int, p: float) -> TermTest:
    return TermTest(group, term, count, size, 100, 20_000, p, p)


def _named(names: dict[int, GroupName]) -> dict[int, str]:
    return {g: n.text for g, n in names.items()}


def test_a_broad_term_is_passed_over_for_the_next_one() -> None:
    ranked = {0: [_test(0, SIGNAL, 90, 100, 1e-90), _test(0, COLLAGEN, 40, 100, 1e-60)]}
    names = name_groups(ranked)
    assert _named(names) == {0: "Collagen"}
    assert names[0].test.term == COLLAGEN


def test_a_group_with_only_broad_terms_or_none_has_no_name() -> None:
    ranked = {
        0: [_test(0, SIGNAL, 90, 100, 1e-90), _test(0, MEMBRANE, 80, 100, 1e-50)],
        1: [],
        2: [_test(2, KINASE, 30, 100, 1e-20)],
    }
    assert _named(name_groups(ranked)) == {2: "Kinase"}


def test_a_shared_name_goes_to_the_group_more_of_whose_members_carry_it() -> None:
    # Group 0 is bigger, so its p-value is smaller, but a larger share of group 1 are kinases.
    ranked = {
        0: [_test(0, KINASE, 120, 400, 1e-80), _test(0, CILIUM, 90, 400, 1e-40)],
        1: [_test(1, KINASE, 60, 80, 1e-50), _test(1, COLLAGEN, 20, 80, 1e-10)],
    }
    assert _named(name_groups(ranked)) == {0: "Cilium", 1: "Kinase"}


def test_equal_shares_go_to_the_smaller_p_value_then_the_lower_group() -> None:
    ranked = {
        3: [_test(3, KINASE, 50, 100, 1e-30), _test(3, CILIUM, 30, 100, 1e-9)],
        5: [_test(5, KINASE, 100, 200, 1e-60), _test(5, COLLAGEN, 60, 200, 1e-9)],
    }
    assert _named(name_groups(ranked)) == {3: "Cilium", 5: "Kinase"}
    tied = {
        7: [_test(7, KINASE, 50, 100, 1e-30), _test(7, CILIUM, 30, 100, 1e-9)],
        4: [_test(4, KINASE, 50, 100, 1e-30), _test(4, COLLAGEN, 30, 100, 1e-9)],
    }
    assert _named(name_groups(tied)) == {4: "Kinase", 7: "Cilium"}


def test_names_that_differ_only_in_case_hyphens_or_spacing_are_the_same_name() -> None:
    assert name_key("RNA-binding") == name_key("RNA  binding") == "rna binding"
    ranked = {
        0: [_test(0, MITO_GO, 180, 200, 1e-90), _test(0, RNA_KW, 30, 200, 1e-9)],
        1: [_test(1, MITO_KW, 50, 100, 1e-40), _test(1, RNA_GO, 60, 100, 1e-30)],
        2: [_test(2, RNA_KW, 20, 100, 1e-20)],
    }
    names = name_groups(ranked)
    assert _named(names) == {0: "Mitochondrion", 1: "RNA binding"}
    assert (names[0].wording, names[0].test.term) == (CAPITALISED, MITO_GO)


def test_a_displaced_group_takes_its_next_name_and_may_displace_another() -> None:
    ranked = {
        0: [_test(0, KINASE, 30, 100, 1e-30), _test(0, CILIUM, 60, 100, 1e-25)],
        1: [_test(1, KINASE, 90, 100, 1e-60)],
        2: [_test(2, CILIUM, 40, 100, 1e-35), _test(2, COLLAGEN, 25, 100, 1e-12)],
        3: [_test(3, COLLAGEN, 20, 100, 1e-11)],
    }
    assert _named(name_groups(ranked)) == {0: "Cilium", 1: "Kinase", 2: "Collagen"}


def test_names_in_random_worlds_always_keep_the_rule() -> None:
    generator = random.Random(20261219)  # noqa: S311 -- fixed seed, test data only
    terms = [Term("keyword", f"KW-9{i:03d}", f"Term {i}") for i in range(12)] + [SIGNAL]
    for _ in range(200):
        ranked: dict[int, list[TermTest]] = {}
        for group in range(generator.randint(1, 9)):
            size = generator.randint(10, 300)
            chosen = generator.sample(terms, generator.randint(0, 5))
            tests = [
                _test(group, t, generator.randint(1, size), size, generator.random())
                for t in chosen
            ]
            ranked[group] = sorted(tests, key=lambda t: t.p_value)
        names = name_groups(ranked)
        assert unstable(ranked, names) == []
        assert len({name_key(n.text) for n in names.values()}) == len(names)


def test_unstable_finds_each_way_a_set_of_names_can_break_the_rule() -> None:
    kinase_0 = _test(0, KINASE, 30, 100, 1e-30)
    kinase_1 = _test(1, KINASE, 90, 100, 1e-60)
    signal_2 = _test(2, SIGNAL, 90, 100, 1e-60)
    ranked = {0: [kinase_0], 1: [kinase_1], 2: [signal_2]}
    found = unstable(
        ranked,
        {
            0: GroupName("Kinase", VERBATIM, kinase_0),
            1: GroupName("Kinase", VERBATIM, kinase_1),
            2: GroupName("Signal", VERBATIM, signal_2),
        },
    )
    assert "groups 0 and 1 share 'Kinase'" in found
    assert "group 2: 'Signal' is a broad term" in found
    assert unstable(ranked, {0: GroupName("Kinase", VERBATIM, kinase_0)}) == [
        "group 1 would rather be 'Kinase' than group 0"
    ]
    assert unstable(ranked, {}) == [
        "group 0 would rather be 'Kinase', which no group is",
        "group 1 would rather be 'Kinase', which no group is",
    ]
    assert unstable(ranked, {0: GroupName("Kinases", VERBATIM, kinase_0)}) == [
        "group 0: 'Kinases' is not the term's shown text",
        "group 1 would rather be 'Kinase', which no group is",
    ]


def test_a_lower_case_first_word_is_capitalised_and_nothing_else_changes() -> None:
    assert shown_text(Term("go", "GO:0005739", "mitochondrion")) == ("Mitochondrion", CAPITALISED)
    krueppel = "krueppel C2H2-type zinc-finger protein family"
    assert shown_text(Term("family", f"family:{krueppel}", krueppel)) == (
        "Krueppel C2H2-type zinc-finger protein family",
        CAPITALISED,
    )
    assert shown_text(Term("keyword", "KW-0507", "mRNA processing")) == (
        "mRNA processing",
        VERBATIM,
    )
    assert shown_text(Term("family", "family:p53 family", "p53 family")) == (
        "p53 family",
        VERBATIM,
    )
    assert shown_text(KINASE) == ("Kinase", VERBATIM)


def test_a_rewording_applies_only_to_the_spelling_it_was_written_for() -> None:
    row = REWORDINGS["GO:0000981"]
    assert shown_text(Term("go", "GO:0000981", row.term)) == (row.wording, REWORDED)
    assert shown_text(Term("go", "GO:0000981", row.term + " (renamed)")) == (
        row.term + " (renamed)",
        VERBATIM,
    )


def test_every_rewording_only_removes_words() -> None:
    def words(text: str) -> list[str]:
        return re.findall(r"[^\s,;()]+", name_key(text))

    for row in REWORDINGS.values():
        kept = words(row.wording)
        source = words(row.term)
        assert kept, row
        position = 0
        for word in kept:
            assert word in source[position:], (row.wording, word)
            position = source.index(word, position) + 1


def test_every_broad_term_and_rewording_says_why() -> None:
    assert all(row.reason.strip() for row in BROAD_TERMS.values())
    assert all(row.reason.strip() for row in REWORDINGS.values())
    assert not set(BROAD_TERMS) & set(REWORDINGS)
