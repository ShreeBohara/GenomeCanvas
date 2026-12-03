"""Label each group of the map by the annotations significantly over-represented in it.

The groups themselves are pinned with the layout (decision record 12): Louvain
communities of the embeddings' nearest-neighbour graph, computed once. Here the
build tests every annotation found in every group against all placed proteins,
corrects for the number of tests, and labels a group only by a term that passes
all three of:

- q-value at most 0.01 (Benjamini-Hochberg over every test in the release);
- at least twice as common in the group as on the whole map;
- carried by at least three members;

and, to be a label rather than only a significant finding, carried by at least
a fifth of the group's members. Without that last rule a large group of poorly
characterised proteins was named after a small family that happened to sit in
it (528 proteins labelled "humanin family" from 13 of them).

The label is the passing term with the smallest p-value (equal ones compared exactly);
ties go to the term more members carry, then to families before keywords
before GO terms, then by identifier. A group where nothing passes gets no
label: an empty label is the honest answer, not a vague one.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

from forge.atlas.enrichment import benjamini_hochberg, hypergeometric_tail, upper_tail_numerator
from forge.atlas.terms import SOURCE_ORDER, Term

Q_MAX: Final = 0.01
FOLD_MIN: Final = 2.0
COUNT_MIN: Final = 3
COVERAGE_MIN: Final = 0.2
TERMS_KEPT: Final = 5


@dataclass(frozen=True, slots=True)
class TermTest:
    group: int
    term: Term
    count: int
    group_size: int
    background_count: int
    background_size: int
    p_value: float
    q_value: float

    @property
    def fold(self) -> float:
        return (self.count / self.group_size) / (self.background_count / self.background_size)

    @property
    def significant(self) -> bool:
        return self.q_value <= Q_MAX and self.fold >= FOLD_MIN and self.count >= COUNT_MIN

    @property
    def can_label(self) -> bool:
        """Significant, and shared by at least a fifth of the group."""
        return self.significant and self.count >= COVERAGE_MIN * self.group_size


def term_tests(membership: Mapping[str, int], terms: Mapping[str, set[Term]]) -> list[TermTest]:
    """Every (group, term) pair with a carrier, with p and q, sorted by group then term."""
    background_size = len(membership)
    sizes: dict[int, int] = {}
    for group in membership.values():
        sizes[group] = sizes.get(group, 0) + 1
    background: dict[Term, int] = {}
    in_group: dict[tuple[int, Term], int] = {}
    for accession, group in membership.items():
        for term in terms.get(accession, ()):
            background[term] = background.get(term, 0) + 1
            in_group[(group, term)] = in_group.get((group, term), 0) + 1
    keys = sorted(in_group, key=lambda gt: (gt[0], gt[1]))
    p_values = [
        hypergeometric_tail(in_group[k], background_size, background[k[1]], sizes[k[0]])
        for k in keys
    ]
    q_values = benjamini_hochberg(p_values)
    return [
        TermTest(
            group=k[0],
            term=k[1],
            count=in_group[k],
            group_size=sizes[k[0]],
            background_count=background[k[1]],
            background_size=background_size,
            p_value=p,
            q_value=q,
        )
        for k, p, q in zip(keys, p_values, q_values, strict=True)
    ]


def ranked_significant(tests: Sequence[TermTest]) -> dict[int, list[TermTest]]:
    """Each group's terms that can label it, best first, by the rule in the module docstring."""
    by_group: dict[int, list[TermTest]] = {}
    for test in tests:
        if test.can_label:
            by_group.setdefault(test.group, []).append(test)
    for group, passing in by_group.items():
        # Within a group every test shares the population and the group size, so
        # equal float p-values (below the smallest double, say) are ordered by
        # their exact numerators over the same denominator.
        seen: dict[float, int] = {}
        for t in passing:
            seen[t.p_value] = seen.get(t.p_value, 0) + 1
        exact = {
            t.term: upper_tail_numerator(
                t.count, t.background_size, t.background_count, t.group_size
            )
            if seen[t.p_value] > 1
            else 0
            for t in passing
        }
        passing.sort(
            key=lambda t: (
                t.p_value,
                exact[t.term],
                -t.count,
                SOURCE_ORDER.index(t.term.source),
                t.term.term_id,
            )
        )
        by_group[group] = passing
    return by_group
