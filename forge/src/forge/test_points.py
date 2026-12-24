import json
from pathlib import Path
from typing import Any

import pytest

from forge.points import MapPoint, PointsEncodingError, encode_points_v1, encoded_length

# The worked examples in docs/formats/points-v1.md, shared with the TypeScript
# reader's tests in packages/query, so the writer and the reader agree byte for byte.
VECTORS = Path(__file__).resolve().parents[3] / "packages/protocol/vectors/points-v1.json"


def _valid() -> list[dict[str, Any]]:
    document = json.loads(VECTORS.read_text(encoding="utf-8"))
    vectors: list[dict[str, Any]] = document["valid"]
    return vectors


@pytest.mark.parametrize("vector", _valid(), ids=lambda v: str(v["why"]))
def test_writes_the_shared_vectors_byte_for_byte(vector: dict[str, Any]) -> None:
    rows = [MapPoint(x, y, c) for x, y, c in vector["rows"]]
    encoded = encode_points_v1(rows)
    assert encoded.hex() == vector["hex"]
    assert len(encoded) == encoded_length(len(rows))


def test_the_shared_vectors_include_the_specifications_worked_example() -> None:
    assert any(
        v["hex"] == "474350540100100002000000000000000000c03f0000c07f000000c00000c07f0003"
        for v in _valid()
    )


def test_refuses_half_a_position() -> None:
    with pytest.raises(PointsEncodingError, match="both"):
        encode_points_v1([MapPoint(1.0, None, 0)])


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), -float("inf"), 1e39])
def test_refuses_values_that_are_not_finite_float32(bad: float) -> None:
    with pytest.raises(PointsEncodingError, match="row 1: y"):
        encode_points_v1([MapPoint(0.0, 0.0, 0), MapPoint(0.0, bad, 0)])


@pytest.mark.parametrize("bad", [-1, 256])
def test_refuses_categories_that_do_not_fit_in_a_byte(bad: int) -> None:
    with pytest.raises(PointsEncodingError, match="category"):
        encode_points_v1([MapPoint(0.0, 0.0, bad)])
