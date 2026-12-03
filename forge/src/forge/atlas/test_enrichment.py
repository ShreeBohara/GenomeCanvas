from __future__ import annotations

from fractions import Fraction
from math import comb

import pytest

from forge.atlas.enrichment import benjamini_hochberg, hypergeometric_tail


def _exact(k: int, n_pop: int, k_pop: int, drawn: int) -> Fraction:
    top = min(k_pop, drawn)
    total = sum(comb(k_pop, i) * comb(n_pop - k_pop, drawn - i) for i in range(k, top + 1))
    return Fraction(total, comb(n_pop, drawn))


@pytest.mark.parametrize(
    ("k", "population", "carriers", "drawn"),
    [(3, 50, 10, 8), (1, 20, 5, 5), (5, 20, 5, 5), (10, 1000, 30, 40), (40, 20000, 60, 300)],
)
def test_the_tail_equals_the_exact_sum(k: int, population: int, carriers: int, drawn: int) -> None:
    got = hypergeometric_tail(k, population, carriers, drawn)
    want = float(_exact(k, population, carriers, drawn))
    assert got == pytest.approx(want, rel=1e-15, abs=0)


def test_the_tail_has_the_right_edges() -> None:
    assert hypergeometric_tail(0, 100, 10, 20) == 1.0
    assert hypergeometric_tail(11, 100, 10, 20) == 0.0
    # Seeing all five carriers in a draw of five from twenty: 1 / C(20, 5).
    assert hypergeometric_tail(5, 20, 5, 5) == 1 / comb(20, 5)


def test_benjamini_hochberg_matches_a_worked_example() -> None:
    # Ten p-values; q_i = min over j >= i of p_(j) · m / j.
    p = [0.01, 0.04, 0.03, 0.005, 0.2, 0.5, 0.9, 0.06, 0.07, 0.08]
    q = benjamini_hochberg(p)
    assert q[3] == pytest.approx(0.05)  # smallest: 0.005 · 10 / 1
    assert q[0] == pytest.approx(0.05)  # 0.01 · 10 / 2
    assert q[2] == pytest.approx(0.1)  # 0.03 · 10 / 3, and 0.04 · 10 / 4 is no smaller
    assert q[7] == pytest.approx(0.08 * 10 / 7)  # 0.06 takes the smaller q of 0.08 at rank 7
    assert q[6] == pytest.approx(0.9)
    assert all(qi >= pi for pi, qi in zip(p, q, strict=True))
