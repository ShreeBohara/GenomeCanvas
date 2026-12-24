from __future__ import annotations

from forge.atlas.groups import ranked_significant, term_tests
from forge.atlas.terms import FAMILY, KEYWORD, Term, family_levels

KINASE = Term(FAMILY, "family:protein kinase superfamily", "protein kinase superfamily")
MEMBRANE = Term(KEYWORD, "KW-0472", "Membrane")


def _world() -> tuple[dict[str, int], dict[str, set[Term]]]:
    membership: dict[str, int] = {}
    terms: dict[str, set[Term]] = {}
    for i in range(400):
        accession = f"P{i:05d}"
        group = 0 if i < 40 else 1 + i % 3
        membership[accession] = group
        held: set[Term] = set()
        if group == 0 and i < 30:
            held.add(KINASE)
        if i % 2 == 0:
            held.add(MEMBRANE)  # everywhere at the same rate: never enriched
        terms[accession] = held
    return membership, terms


def test_a_concentrated_family_labels_its_group_and_nothing_labels_the_rest() -> None:
    membership, terms = _world()
    ranked = ranked_significant(term_tests(membership, terms))
    assert ranked[0][0].term == KINASE
    assert ranked[0][0].count == 30
    assert all(t.term != MEMBRANE for ts in ranked.values() for t in ts)
    assert set(ranked) == {0}


def test_a_term_with_too_few_members_is_not_a_label() -> None:
    membership, terms = _world()
    for i in range(2, 30):
        terms[f"P{i:05d}"].discard(KINASE)
    ranked = ranked_significant(term_tests(membership, terms))
    assert 0 not in ranked


def test_every_test_has_a_q_value_no_smaller_than_its_p_value() -> None:
    membership, terms = _world()
    tests = term_tests(membership, terms)
    assert tests
    assert all(t.q_value >= t.p_value for t in tests)


def test_family_levels_are_read_from_uniprot_similarity_text() -> None:
    text = (
        "Belongs to the protein kinase superfamily. Ser/Thr protein kinase family. CAMK subfamily."
    )
    assert family_levels(text) == [
        "protein kinase superfamily",
        "Ser/Thr protein kinase family",
        "CAMK subfamily",
    ]
    assert family_levels("In the N-terminal section; belongs to the GART family.") == [
        "GART family"
    ]
    assert family_levels("Belongs to the TMA7 family.") == ["TMA7 family"]


def test_a_significant_term_shared_by_under_a_fifth_of_the_group_is_not_its_label() -> None:
    membership, terms = _world()
    for i in range(7, 30):
        terms[f"P{i:05d}"].discard(KINASE)  # 7 of the group's 40 keep it: 17.5%
    tests = term_tests(membership, terms)
    kinase = next(t for t in tests if t.group == 0 and t.term == KINASE)
    assert kinase.significant
    assert not kinase.can_label
    assert 0 not in ranked_significant(tests)
