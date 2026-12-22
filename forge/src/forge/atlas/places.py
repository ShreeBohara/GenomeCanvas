"""Where a group's name stands: on one of its own proteins, among as many others as it can.

A name says "these proteins are …", so it has to be written over them. The members'
mean position, which earlier releases used, can fall between a group's islands or in
the bay of a crescent, over another group's proteins.

The rule, for each group:

1. Take each member in turn and look at the 25 placed proteins nearest to it, itself
   included. The more of them that belong to the group, the better the member.
2. Among equals, look at as many nearest proteins as the group has members. This
   prefers the group's largest island to a small one.
3. Among equals still, the member closest to the group's proteins found in step 2, by the
   sum of the squared distances. This is the middle of the island and not its edge.
4. Then the first accession.

Distances are compared as whole numbers, on a grid of 1/1024 of a map unit, and equal
distances by accession, so that every machine picks the same protein.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Final

import numpy as np

NEAREST: Final = 25
# More than half of the 25. A group with fewer members than this cannot reach it, however
# it lies on the map, and is held only to standing on one of its own.
MAJORITY: Final = NEAREST // 2 + 1
GRID: Final = 1024
_BLOCK: Final = 64


@dataclass(frozen=True)
class Place:
    accession: str
    x: float
    y: float
    nearest: int
    own: int


def _own_near(
    grid: np.ndarray, mine: np.ndarray, rows: np.ndarray, count: int
) -> tuple[np.ndarray, np.ndarray]:
    """Among the `count` proteins nearest to each of `rows`: how many are the group's own,
    and the sum of the squared distances to those. Equal distances go by row number.

    Every number here is a whole number below 2**53, so the arithmetic is exact.
    """
    x, y = grid
    counts, sums = [], []
    for start in range(0, len(rows), _BLOCK):
        block = rows[start : start + _BLOCK]
        distance = (x[block, None] - x) ** 2 + (y[block, None] - y) ** 2
        key = distance * len(x) + np.arange(len(x))
        found = np.argpartition(key, count - 1, axis=1)[:, :count]
        own = mine[found]
        counts.append(own.sum(axis=1))
        sums.append((np.take_along_axis(distance, found, axis=1) * own).sum(axis=1))
    return np.concatenate(counts), np.concatenate(sums)


def name_places(
    positions: Mapping[str, tuple[float, float]], membership: Mapping[str, int]
) -> dict[int, Place]:
    """The place of each group's name, from every placed protein's position and group."""
    accessions = sorted(membership)
    groups = np.array([membership[a] for a in accessions])
    points = np.array([positions[a] for a in accessions], dtype=np.float64).T
    grid = np.floor(points * GRID + 0.5)
    if (np.ptp(grid, axis=1) ** 2).sum() * (len(accessions) + 1) >= 2.0**53:
        raise ValueError("the map is too wide or too full for distances to be compared exactly")
    nearest = min(NEAREST, len(accessions))
    places: dict[int, Place] = {}
    for group in sorted(set(membership.values())):
        mine = groups == group
        rows = np.flatnonzero(mine)
        own, _ = _own_near(grid, mine, rows, nearest)
        best = rows[own == own.max()]
        widely, spread = _own_near(grid, mine, best, len(rows))
        row = int(best[np.lexsort((best, spread, -widely))[0]])
        x, y = positions[accessions[row]]
        places[group] = Place(accessions[row], x, y, nearest, int(own.max()))
    return places
