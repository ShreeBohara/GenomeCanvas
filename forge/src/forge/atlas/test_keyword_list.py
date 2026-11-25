from __future__ import annotations

import pytest

from forge.atlas.keyword_list import KeywordListError, parse_keyword_list

SAMPLE = """Some header text
___________________________________________________________________________
ID   2Fe-2S.
AC   KW-0001
DE   Protein which contains at least one 2Fe-2S iron-sulfur cluster.
HI   Ligand: Iron; Iron-sulfur; 2Fe-2S.
HI   Ligand: Metal-binding; 2Fe-2S.
CA   Ligand.
//
IC   Ligand.
AC   KW-9993
DE   A category, not a keyword.
//
ID   Kinase.
AC   KW-0418
HI   Molecular function: Transferase; Kinase.
CA   Molecular function.
//
"""


def test_keywords_are_read_with_category_and_hierarchy_and_categories_skipped() -> None:
    keywords = parse_keyword_list(SAMPLE.splitlines(keepends=True))
    assert [(k.keyword_id, k.keyword, k.category) for k in keywords] == [
        ("KW-0001", "2Fe-2S", "Ligand"),
        ("KW-0418", "Kinase", "Molecular function"),
    ]
    assert keywords[0].hierarchy == (
        "Ligand: Iron; Iron-sulfur; 2Fe-2S.",
        "Ligand: Metal-binding; 2Fe-2S.",
    )


def test_an_unknown_category_is_refused() -> None:
    with pytest.raises(KeywordListError):
        parse_keyword_list(["ID   Odd.\n", "AC   KW-0002\n", "CA   Gossip.\n", "//\n"])
