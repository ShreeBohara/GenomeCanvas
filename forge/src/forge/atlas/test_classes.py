from __future__ import annotations

from forge.atlas.classes import ALL_CLASSES, CLASSES, NOT_CLASSIFIED, OTHER, assign, rule_keywords

ROLE = {"KW-0418", "KW-0675", "KW-0010", "KW-9999"}


def test_the_first_matching_class_in_the_written_order_wins() -> None:
    # A receptor tyrosine kinase: Receptor and Kinase. Receptor comes first.
    assert assign(["KW-0418", "KW-0675"], ROLE).class_id == "receptor"
    assert assign(["KW-0418", "KW-0675"], ROLE).keyword_id == "KW-0675"
    assert assign(["KW-0418"], ROLE).class_id == "enzyme"


def test_other_needs_a_role_keyword_and_not_classified_has_none() -> None:
    assert assign(["KW-9999"], ROLE).class_id == OTHER
    assert assign(["KW-0597"], ROLE).class_id == NOT_CLASSIFIED  # Phosphoprotein, a PTM
    assert assign([], ROLE).class_id == NOT_CLASSIFIED


def test_there_are_at_most_eight_classes_plus_other_and_not_classified() -> None:
    assert len(CLASSES) <= 8
    assert [c for c, _ in ALL_CLASSES][-2:] == [OTHER, NOT_CLASSIFIED]
    assert len(rule_keywords()) == sum(len(c.keywords) for c in CLASSES)
