"""A sanity check a biologist would recognise: do well-known families come out as groups?

Each family is defined from curated data alone (a UniProt family, keyword or
gene-symbol pattern), never from the map. The report says, for each, how many
members are placed, how many groups they fall into, and how much of the family
the largest of those groups holds. A family spread thinly over many groups is
reported as split; nothing is hidden.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Final

from forge.atlas.terms import FAMILY, KEYWORD, Term
from forge.pipeline.arrow import Table


@dataclass(frozen=True, slots=True)
class Family:
    name: str
    definition: str
    member: Callable[[set[Term], str | None], bool]


def _has_family(prefix: str) -> Callable[[set[Term], str | None], bool]:
    return lambda terms, _: any(t.source == FAMILY and t.name.startswith(prefix) for t in terms)


def _has_keywords(*ids: str) -> Callable[[set[Term], str | None], bool]:
    return lambda terms, _: all(
        any(t.source == KEYWORD and t.term_id == k for t in terms) for k in ids
    )


def _symbol(pattern: str) -> Callable[[set[Term], str | None], bool]:
    compiled = re.compile(pattern)
    return lambda _, symbol: symbol is not None and compiled.match(symbol) is not None


FAMILIES: Final[tuple[Family, ...]] = (
    Family(
        "Protein kinases",
        "UniProt family 'protein kinase superfamily'",
        _has_family("protein kinase superfamily"),
    ),
    Family(
        "Olfactory receptors",
        "keywords Olfaction (KW-0552) and G protein-coupled receptor (KW-0297)",
        _has_keywords("KW-0552", "KW-0297"),
    ),
    Family(
        "C2H2 zinc-finger proteins",
        "UniProt family 'krueppel C2H2-type zinc-finger protein family'",
        _has_family("krueppel C2H2-type zinc-finger protein family"),
    ),
    Family(
        "Ribosomal proteins, cytosolic",
        "keyword Ribosomal protein (KW-0689) without Mitochondrion (KW-0496)",
        lambda terms, symbol: (
            _has_keywords("KW-0689")(terms, symbol) and not _has_keywords("KW-0496")(terms, symbol)
        ),
    ),
    Family(
        "Ribosomal proteins, mitochondrial",
        "keywords Ribosomal protein (KW-0689) and Mitochondrion (KW-0496)",
        _has_keywords("KW-0689", "KW-0496"),
    ),
    Family(
        "Histones",
        "a UniProt family whose name begins 'histone H'",
        _has_family("histone H"),
    ),
    Family(
        "Immunoglobulin gene segments",
        "gene symbol beginning IGH, IGK or IGL followed by V, D, J or C",
        _symbol(r"IG[HKL][VDJC]"),
    ),
)


def family_report(
    membership: Mapping[str, int],
    terms: Mapping[str, set[Term]],
    labels: Mapping[int, str | None],
    proteins: Table,
) -> list[dict[str, object]]:
    symbols = {
        str(a): (None if s is None else str(s))
        for a, s in zip(proteins.column("accession"), proteins.column("gene_symbol"), strict=True)
    }
    sizes: dict[int, int] = {}
    for group in membership.values():
        sizes[group] = sizes.get(group, 0) + 1
    report: list[dict[str, object]] = []
    for family in FAMILIES:
        members = sorted(a for a in symbols if family.member(terms.get(a, set()), symbols[a]))
        placed = [a for a in members if a in membership]
        counts: dict[int, int] = {}
        for accession in placed:
            counts[membership[accession]] = counts.get(membership[accession], 0) + 1
        top = sorted(counts.items(), key=lambda gc: (-gc[1], gc[0]))
        largest = top[0] if top else None
        report.append(
            {
                "family": family.name,
                "definition": family.definition,
                "members": len(members),
                "placed": len(placed),
                "groups": len(counts),
                "groups_holding_90_percent": _groups_for(top, 0.9 * len(placed)),
                "largest_group": None
                if largest is None
                else {
                    "group": largest[0],
                    "members_of_family": largest[1],
                    "share_of_family": round(largest[1] / len(placed), 3),
                    "group_size": sizes[largest[0]],
                    "share_of_group": round(largest[1] / sizes[largest[0]], 3),
                    "label": labels.get(largest[0]),
                },
            }
        )
    return report


def _groups_for(top: list[tuple[int, int]], target: float) -> int:
    covered = 0
    for used, (_, count) in enumerate(top, start=1):
        covered += count
        if covered >= target:
            return used
    return len(top)
