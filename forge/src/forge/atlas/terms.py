"""What a group may be labelled by: UniProt families, keywords and manually asserted GO terms.

- **Families** come from UniProt's sequence similarity comments ("Belongs to the
  protein kinase superfamily. Ser/Thr protein kinase family."). Each level is a
  term of its own, so a group of kinases can be labelled by the superfamily
  and a smaller group by its family.
- **Keywords**, except those in the categories Technical term and Coding
  sequence diversity, which describe the record (alternative splicing,
  reference proteome) rather than the protein.
- **GO terms**, only where a curator made the assertion: annotations whose
  evidence code is automatic in the table evidence_codes are left out.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Final

FAMILY: Final = "family"
KEYWORD: Final = "keyword"
GO: Final = "go"
# When two terms are equally significant, the more specific source labels the group.
SOURCE_ORDER: Final = (FAMILY, KEYWORD, GO)
EXCLUDED_KEYWORD_CATEGORIES: Final = frozenset({"Technical term", "Coding sequence diversity"})
_BELONGS: Final = re.compile(r"[Bb]elongs to the (.+)")
_FAMILY_END: Final = re.compile(r"(?:sub|super)?family\Z")


@dataclass(frozen=True, slots=True, order=True)
class Term:
    source: str
    term_id: str
    name: str


def family_levels(text: str) -> list[str]:
    """The family names in one similarity comment, outermost first."""
    levels: list[str] = []
    for sentence in (s.strip() for s in text.split(". ")):
        sentence = sentence.rstrip(".").strip()
        match = _BELONGS.search(sentence)
        phrase = match.group(1).strip() if match else sentence
        if _FAMILY_END.search(phrase) and phrase not in levels:
            levels.append(phrase)
    return levels


def protein_terms(
    keywords: Iterable[tuple[str, str, str]],
    keyword_categories: Mapping[str, str],
    similarity: Iterable[tuple[str, str]],
    go: Iterable[tuple[str, str, str, str]],
    automatic_codes: set[str],
) -> dict[str, set[Term]]:
    """Accession to its terms.

    `keywords`: (accession, keyword id, keyword); `similarity`: (accession, text);
    `go`: (accession, GO id, term, evidence code).
    """
    terms: dict[str, set[Term]] = {}
    for accession, keyword_id, name in keywords:
        if keyword_categories.get(keyword_id) in EXCLUDED_KEYWORD_CATEGORIES:
            continue
        terms.setdefault(accession, set()).add(Term(KEYWORD, keyword_id, name))
    for accession, text in similarity:
        for level in family_levels(text):
            terms.setdefault(accession, set()).add(Term(FAMILY, f"family:{level}", level))
    for accession, go_id, name, code in go:
        if code in automatic_codes:
            continue
        terms.setdefault(accession, set()).add(Term(GO, go_id, name))
    return terms
