"""Compact vectors for the browser: a pinned projection to 256 values, then one byte per value.

The projection matrix comes from a singular value decomposition, which no two
floating-point libraries compute identically, so it is a pinned derived
artifact (decision record 12), stored as whole numbers. Applying it is integer
arithmetic only, as is the rounding to one byte, so the compact vectors are the
same bytes on every machine.

Measured on the 20,324 embedded proteins (step 2D report): of each protein's ten
nearest neighbours by cosine similarity on the original 1,024 values, 92.6% are
still among its ten nearest after projection and 92.3% after rounding to bytes.
Centring the vectors first, as ordinary PCA does, kept only 83.8%: cosine
similarity is measured from the origin, and centring moves it.
"""

from __future__ import annotations

import io
from pathlib import Path
from typing import Final

import numpy as np
import numpy.typing as npt

from forge.atlas.embeddings import DIMENSION, Int64Matrix

DERIVED_ID: Final = "projection"
COMPONENTS: Final = 256
# Largest whole number a projection entry may have: it is stored as int16.
ENTRY_LIMIT: Final = 32_767
Q_LIMIT: Final = 127

Int16Matrix = npt.NDArray[np.int16]
Int8Matrix = npt.NDArray[np.int8]


class ProjectionError(ValueError):
    """The pinned projection is not a 1,024 x 256 matrix of int16, or a vector cannot be rounded."""


def encode_projection(matrix: Int16Matrix) -> bytes:
    check_projection(matrix)
    buffer = io.BytesIO()
    np.save(buffer, np.ascontiguousarray(matrix, dtype="<i2"), allow_pickle=False)
    return buffer.getvalue()


def read_projection(path: Path) -> Int16Matrix:
    matrix: Int16Matrix = np.load(path, allow_pickle=False)
    check_projection(matrix)
    return matrix


def check_projection(matrix: npt.NDArray[np.generic]) -> None:
    if matrix.shape != (DIMENSION, COMPONENTS) or matrix.dtype != np.dtype("<i2"):
        raise ProjectionError(
            f"the projection is {matrix.shape} {matrix.dtype}, "
            f"not ({DIMENSION}, {COMPONENTS}) int16"
        )


def project(vectors: Int64Matrix, matrix: Int16Matrix) -> Int64Matrix:
    """Exact integer projection. Bounds: |value| < 2^25, |entry| < 2^15, 1,024 terms: under 2^50."""
    if vectors.shape[1] != DIMENSION:
        raise ProjectionError(f"vectors have {vectors.shape[1]} values, not {DIMENSION}")
    if vectors.size and int(np.abs(vectors).max()) >= 2**25:
        raise ProjectionError("a vector value is too large for exact integer projection")
    product: Int64Matrix = np.matmul(vectors, matrix.astype(np.int64))
    return product


def quantise_rows(projected: Int64Matrix) -> Int8Matrix:
    """Each row scaled so its largest magnitude is 127, rounded half away from zero, exactly.

    Cosine similarity ignores a row's length, so the scale is not stored. A row
    of zeros cannot be scaled and is refused.
    """
    peak = np.abs(projected).max(axis=1, keepdims=True)
    if (peak == 0).any():
        raise ProjectionError("a projected vector is all zeros")
    magnitude = np.abs(projected)
    # round(127 |y| / m) = floor((2·127·|y| + m) / (2m)), in integers.
    rounded = (2 * Q_LIMIT * magnitude + peak) // (2 * peak)
    signed = np.where(projected < 0, -rounded, rounded)
    result: Int8Matrix = signed.astype(np.int8)
    return result


def compact_vectors(vectors: Int64Matrix, matrix: Int16Matrix) -> Int8Matrix:
    return quantise_rows(project(vectors, matrix))
