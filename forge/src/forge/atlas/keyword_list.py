"""UniProt's keyword vocabulary (`keywlist.txt`): each keyword's category and hierarchy.

The UniProt XML gives each protein's keywords but not which of UniProt's ten
categories a keyword belongs to. The colour classes and the group labels need
that, so the pinned keyword list is read here.
"""

from __future__ import annotations

import gzip
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from forge.pipeline.arrow import Table, build_table
from forge.pipeline.schema import Column, TableSchema

ARTIFACT: Final = "uniprot_keywords"
CATEGORIES: Final = (
    "Biological process",
    "Cellular component",
    "Coding sequence diversity",
    "Developmental stage",
    "Disease",
    "Domain",
    "Ligand",
    "Molecular function",
    "PTM",
    "Technical term",
)

KEYWORD_LIST: Final = TableSchema(
    name="keyword_list",
    description="Every keyword in UniProt's controlled vocabulary, with its category and its "
    "place in UniProt's keyword hierarchy.",
    sources=("uniprot",),
    key=("keyword_id",),
    columns=(
        Column(
            "keyword_id", "string", "UniProt keyword identifier, for example KW-0418.", "identifier"
        ),
        Column("keyword", "string", "The keyword, for example Kinase.", "curated"),
        Column(
            "category",
            "string",
            "Which of UniProt's ten keyword categories it belongs to, for example Molecular "
            "function.",
            "curated",
        ),
        Column(
            "hierarchy",
            "list<string>",
            "Each path from a category down to this keyword, as UniProt writes it, for example "
            "'Molecular function: Transferase; Kinase.'. Empty for a keyword at the top.",
            "curated",
        ),
    ),
)


@dataclass(frozen=True, slots=True)
class Keyword:
    keyword_id: str
    keyword: str
    category: str
    hierarchy: tuple[str, ...]


class KeywordListError(ValueError):
    """The keyword list does not follow UniProt's documented line format."""


def parse_keyword_list(lines: Iterable[str]) -> list[Keyword]:
    """Keyword entries (ID lines) only; category entries (IC lines) are skipped."""
    keywords: list[Keyword] = []
    entry: dict[str, list[str]] = {}
    started = False
    for line in lines:
        line = line.rstrip("\n")
        if line.startswith(("ID   ", "IC   ")):
            started = True
            entry = {line[:2]: [line[5:]]}
            continue
        if not started:
            continue
        if line.startswith("//"):
            if "ID" in entry:
                keywords.append(_keyword(entry))
            entry = {}
            continue
        if len(line) > 5 and line[2:5] == "   ":
            entry.setdefault(line[:2], []).append(line[5:])
    if not keywords:
        raise KeywordListError("no keyword entries found")
    return keywords


def _keyword(entry: dict[str, list[str]]) -> Keyword:
    name = entry["ID"][0]
    accession = entry.get("AC", [""])[0]
    category = entry.get("CA", [""])[0].rstrip(".")
    if not name.endswith(".") or not accession.startswith("KW-") or category not in CATEGORIES:
        raise KeywordListError(f"malformed keyword entry {name!r} {accession!r} {category!r}")
    return Keyword(accession, name[:-1], category, tuple(entry.get("HI", [])))


def read_keyword_list(path: Path) -> list[Keyword]:
    opener = gzip.open if path.read_bytes()[:2] == b"\x1f\x8b" else open
    with opener(path, "rt", encoding="utf-8") as handle:
        return parse_keyword_list(handle)


def keyword_table(keywords: Iterable[Keyword]) -> Table:
    rows = list(keywords)
    return build_table(
        KEYWORD_LIST,
        {
            "keyword_id": [k.keyword_id for k in rows],
            "keyword": [k.keyword for k in rows],
            "category": [k.category for k in rows],
            "hierarchy": [list(k.hierarchy) for k in rows],
        },
    )
