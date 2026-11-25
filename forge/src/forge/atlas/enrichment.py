"""Over-representation in a group: one-sided hypergeometric test, Benjamini-Hochberg correction.

For a group of n proteins drawn from N placed proteins, of which K carry a term,
the p-value of seeing k or more carriers in the group is

    P(X >= k) = sum over i from k to min(K, n) of C(K, i) C(N - K, n - i) / C(N, n).

It is computed with Python's whole numbers and one correctly rounded division
(summing whichever tail has fewer terms, the lower one subtracted from 1 exactly),
never with a floating-point log-gamma function, because those differ in the last
bit between operating systems and the release must be byte-identical on all of
them. Terms of the sum fall off geometrically past the mode; the sum stops once
the rest cannot exceed 2^-64 of what it has, which bounds the relative error far
below anything a reader sees, and stops the same way on every machine.

Benjamini-Hochberg q-values are then computed over every test in the release
together, so the false discovery rate is controlled across all groups at once.
"""

from __future__ import annotations

from collections.abc import Sequence
from functools import lru_cache
from math import comb
from typing import Final

_TAIL_BITS: Final = 64


def hypergeometric_tail(k: int, population: int, carriers: int, drawn: int) -> float:
    """P(X >= k), X hypergeometric: `drawn` from `population`, of which `carriers` carry it."""
    if not 0 <= carriers <= population or not 0 <= drawn <= population:
        raise ValueError("carriers and drawn must lie between 0 and the population")
    low = max(0, drawn + carriers - population)
    high = min(carriers, drawn)
    if k <= low:
        return 1.0
    if k > high:
        return 0.0
    rest = population - carriers
    whole = _choose(population, drawn)
    if k - low < high - k:
        # Fewer terms below k than above: sum the lower tail exactly and subtract.
        term = comb(carriers, low) * comb(rest, drawn - low)
        lower = term
        for i in range(low, k - 1):
            term = term * ((carriers - i) * (drawn - i)) // ((i + 1) * (rest - drawn + i + 1))
            lower += term
        return (whole - lower) / whole
    term = comb(carriers, k) * comb(rest, drawn - k)
    total = term
    i = k
    while i < high:
        numerator = (carriers - i) * (drawn - i)
        denominator = (i + 1) * (rest - drawn + i + 1)
        # Each term is a whole number, so this division is exact.
        term = term * numerator // denominator
        i += 1
        total += term
        # Ratios only shrink from here on, so the rest of the sum is at most
        # term · r / (1 - r) with r the next ratio. Stop when that is negligible.
        if i < high:
            next_num = (carriers - i) * (drawn - i)
            next_den = (i + 1) * (rest - drawn + i + 1)
            if next_num < next_den and (term * next_num) << _TAIL_BITS < total * (
                next_den - next_num
            ):
                break
    return total / whole


def upper_tail_numerator(k: int, population: int, carriers: int, drawn: int) -> int:
    """The exact, untruncated numerator of P(X >= k); the denominator is C(population, drawn).

    Used only to order terms whose floating-point p-values are equal, such as
    two p-values below the smallest double.
    """
    rest = population - carriers
    high = min(carriers, drawn)
    if k > high:
        return 0
    term = comb(carriers, k) * comb(rest, drawn - k)
    total = term
    for i in range(k, high):
        term = term * ((carriers - i) * (drawn - i)) // ((i + 1) * (rest - drawn + i + 1))
        total += term
    return total


@lru_cache(maxsize=4096)
def _choose(n: int, k: int) -> int:
    return comb(n, k)


def benjamini_hochberg(p_values: Sequence[float]) -> list[float]:
    """q-values in input order: the smallest false discovery rate at which each test is called."""
    m = len(p_values)
    if m == 0:
        return []
    order = sorted(range(m), key=lambda i: (p_values[i], i))
    q = [0.0] * m
    running = 1.0
    for rank in range(m, 0, -1):
        index = order[rank - 1]
        running = min(running, p_values[index] * m / rank)
        q[index] = running
    return q
