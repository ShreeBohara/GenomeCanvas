"""Cross-language format example and independent checks on model eligibility and simplification."""

import hashlib
import json
import struct
from pathlib import Path

import pytest

from forge.atlas.map_shapes import map_shape_files, reduce_trace
from forge.points import MapPoint, encode_points_v1

VECTOR = Path(__file__).resolve().parents[4] / "packages/protocol/vectors/map-shapes-1.json"


def _record(points: list[tuple[int, int, int]]) -> bytes:
    return b"".join(struct.pack("<iiiH", *point, 8000) for point in points)


def _sample(status: str = "missing", damage: bool = False) -> dict[str, bytes]:
    accessions = ["A", "B", "C"]
    points = encode_points_v1([MapPoint(1.5, -2, 1), MapPoint(0.25, 4, 0), MapPoint(None, None, 2)])
    data = _record([(-2, -1, 0), (0, 1, 0), (2, -1, 0)])
    model = {
        "fragment": 1,
        "start": 1,
        "end": 3,
        "offset": 0,
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    rows = [
        {"accession": "A", "status": "single", "models": [model]},
        {
            "accession": "B",
            "status": status,
            "models": [model, model] if status == "fragments" else [],
        },
        {"accession": "C", "status": "single", "models": [model]},
    ]
    block = json.dumps({"first_row": 0, "rows": rows}).encode()
    return {
        key: raw
        for key, raw, _, _ in map_shape_files(
            points, accessions, [block], bytes(len(data)) if damage else data
        )
    }


def test_shared_binary_vector_omits_absent_unplaced_and_fragmented_models() -> None:
    vector = json.loads(VECTOR.read_text())
    expected = {key: bytes.fromhex(value) for key, value in vector.items()}
    assert _sample() == expected
    assert _sample("fragments") == expected
    assert list(struct.iter_unpack("<bbb", expected["shape-pack"][4:13])) == [
        (-127, -64, 0),
        (0, 64, 0),
        (127, -64, 0),
    ]


def test_refuses_bad_coverage_and_changed_source() -> None:
    with pytest.raises(ValueError, match="model count"):
        _sample("single")
    with pytest.raises(ValueError, match="unverified"):
        _sample(damage=True)


def test_degenerate_and_single_residue_traces() -> None:
    for n in (1, 2, 32, 64, 65):
        low, high = reduce_trace(_record([(18, 5, -19)] * n))
        assert low == bytes(3 * min(32, n))
        assert high == bytes(3 * min(64, n))
    with pytest.raises(ValueError, match="incomplete"):
        reduce_trace(b"x")


def test_quantization_is_translation_and_scale_invariant_and_both_levels_keep_turns() -> None:
    points = [(i, 0, 0) for i in range(100)]
    points[57] = (57, 90, -30)
    low, high = reduce_trace(_record(points))
    assert (low, high) == reduce_trace(
        _record([(3 * x + 100, 3 * y - 11, 3 * z + 8) for x, y, z in points])
    )
    for encoded in (low, high):
        trace = list(struct.iter_unpack("<bbb", encoded))
        assert trace[0][0] == -127
        assert trace[-1][0] == 127
        assert any(y > 100 and z < 0 for _, y, z in trace)
        assert [x for x, _, _ in trace] == sorted(x for x, _, _ in trace)
    fine = list(struct.iter_unpack("<bbb", high))
    assert [p for p in fine if p in list(struct.iter_unpack("<bbb", low))] == list(
        struct.iter_unpack("<bbb", low)
    )


def test_equal_distances_choose_earliest_source_index() -> None:
    low, _ = reduce_trace(_record([(i, 0, 0) for i in range(70)]))
    xs = [x for x, _, _ in struct.iter_unpack("<bbb", low)]
    assert xs[:-1] == [round((2 * i - 69) * 127 / 69) for i in range(31)]
    assert xs[-1] == 127
