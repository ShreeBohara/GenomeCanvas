from __future__ import annotations

import numpy as np
import pytest

from forge.atlas.projection import (
    ProjectionError,
    check_projection,
    encode_projection,
    project,
    quantise_rows,
)


def test_rounding_is_half_away_from_zero_and_the_peak_is_127() -> None:
    projected = np.array([[254, -127, 1, 0], [-3, 1, 2, 0]], dtype=np.int64)
    q = quantise_rows(projected)
    assert q.dtype == np.int8
    # Row 0: 127·y/254 = 127, -63.5 → -64, 0.5 → 1, 0.
    assert q[0].tolist() == [127, -64, 1, 0]
    # Row 1: 127·y/3 = -127, 42.33 → 42, 84.67 → 85, 0.
    assert q[1].tolist() == [-127, 42, 85, 0]


def test_a_zero_row_is_refused() -> None:
    with pytest.raises(ProjectionError):
        quantise_rows(np.zeros((1, 4), dtype=np.int64))


def test_projection_is_exact_integer_arithmetic() -> None:
    rng = np.random.default_rng(7)
    vectors = rng.integers(-(2**24), 2**24, size=(3, 1024), dtype=np.int64)
    matrix = rng.integers(-32767, 32768, size=(1024, 256), dtype=np.int64).astype("<i2")
    got = project(vectors, matrix)
    row, col = 2, 200
    expected = sum(int(vectors[row, i]) * int(matrix[i, col]) for i in range(1024))
    assert int(got[row, col]) == expected


def test_only_a_1024_by_256_int16_matrix_is_a_projection() -> None:
    with pytest.raises(ProjectionError):
        check_projection(np.zeros((1024, 128), dtype="<i2"))
    with pytest.raises(ProjectionError):
        check_projection(np.zeros((1024, 256), dtype=np.float32))
    data = encode_projection(np.zeros((1024, 256), dtype="<i2"))
    assert data[:6] == b"\x93NUMPY"
