from __future__ import annotations

import math
import random

import pytest

from forge.atlas.places import MAJORITY, NEAREST, name_places


def _disc(x: float, y: float, count: int, radius: float, seed: int) -> list[tuple[float, float]]:
    rng = random.Random(seed)  # noqa: S311 -- a made-up map, not a secret
    found: list[tuple[float, float]] = []
    while len(found) < count:
        dx, dy = rng.uniform(-radius, radius), rng.uniform(-radius, radius)
        if math.hypot(dx, dy) <= radius:
            found.append((x + dx, y + dy))
    return found


def _map(groups: dict[int, list[tuple[float, float]]]) -> tuple[dict, dict]:  # type: ignore[type-arg]
    positions: dict[str, tuple[float, float]] = {}
    membership: dict[str, int] = {}
    for group, points in groups.items():
        for i, point in enumerate(points):
            positions[f"G{group}-{i:04d}"] = point
            membership[f"G{group}-{i:04d}"] = group
    return positions, membership


def _own_near(positions: dict, membership: dict, group: int, x: float, y: float) -> int:  # type: ignore[type-arg]
    """Counted the plain way, sharing nothing with the rule."""
    near = sorted(positions, key=lambda a: math.dist(positions[a], (x, y)))[:NEAREST]
    return sum(membership[a] == group for a in near)


def test_two_islands_with_another_group_between_them_put_the_name_on_the_larger() -> None:
    left, right = _disc(-20, 0, 60, 3, 1), _disc(20, 0, 90, 3, 2)
    positions, membership = _map({0: left + right, 1: _disc(0, 0, 200, 4, 3)})
    mean_x = sum(x for x, _ in left + right) / 150
    mean_y = sum(y for _, y in left + right) / 150
    assert abs(mean_x) < 8
    place = name_places(positions, membership)[0]
    assert _own_near(positions, membership, 0, mean_x, mean_y) < MAJORITY
    assert place.own == NEAREST == _own_near(positions, membership, 0, place.x, place.y)
    assert math.dist((place.x, place.y), (20, 0)) < 1, "not near the middle of the larger island"


def test_a_ring_around_another_group_puts_the_name_on_the_ring() -> None:
    rng = random.Random(4)  # noqa: S311
    turns = [rng.uniform(0, 2 * math.pi) for _ in range(300)]
    ring = [(10 * math.cos(t), 10 * math.sin(t)) for t in turns]
    positions, membership = _map({0: ring, 1: _disc(0, 0, 200, 6, 5)})
    place = name_places(positions, membership)[0]
    assert math.hypot(place.x, place.y) == pytest.approx(10)
    assert _own_near(positions, membership, 0, place.x, place.y) >= MAJORITY


def test_the_place_is_the_member_no_other_member_beats() -> None:
    rng = random.Random(6)  # noqa: S311
    groups = {g: _disc(rng.uniform(-6, 6), rng.uniform(-6, 6), 40, 5, g) for g in range(5)}
    positions, membership = _map(groups)
    for group, place in name_places(positions, membership).items():
        counts = {
            a: _own_near(positions, membership, group, *positions[a])
            for a, g in membership.items()
            if g == group
        }
        assert membership[place.accession] == group
        assert (place.x, place.y) == positions[place.accession]
        assert place.own == counts[place.accession] == max(counts.values())


def test_equal_members_are_told_apart_by_accession_whatever_order_they_come_in() -> None:
    square = {"P4": (0.0, 0.0), "P3": (1.0, 0.0), "P2": (0.0, 1.0), "P1": (1.0, 1.0)}
    membership = dict.fromkeys(square, 7)
    backwards = dict(reversed(square.items()))
    assert name_places(square, membership)[7].accession == "P1"
    assert name_places(backwards, membership) == name_places(square, membership)


def test_a_lone_member_far_from_everything_still_carries_its_groups_name() -> None:
    positions, membership = _map({0: [(50.0, 50.0)], 1: _disc(0, 0, 100, 4, 8)})
    place = name_places(positions, membership)[0]
    assert (place.x, place.y, place.nearest, place.own) == (50.0, 50.0, 25, 1)


def test_a_map_too_wide_to_compare_exactly_is_refused() -> None:
    with pytest.raises(ValueError, match="compared exactly"):
        name_places({"P1": (0.0, 0.0), "P2": (1e8, 0.0)}, {"P1": 0, "P2": 0})
