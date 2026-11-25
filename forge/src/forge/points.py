"""The points format, version 0. The specification is `docs/formats/points-v0.md`.

Little-endian throughout:

    offset  size  field
    0       4     magic, the ASCII bytes "GCPT"
    4       2     format version, uint16, 0
    6       2     header length in bytes, uint16, 16
    8       4     row count n, uint32
    12      4     reserved, uint32, 0
    16      4n    x, float32 per row
    16+4n   4n    y, float32 per row
    16+8n   n     category, uint8 per row
"""

from __future__ import annotations

import math
import struct
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final

MAGIC: Final = b"GCPT"
VERSION: Final = 0
HEADER_LENGTH: Final = 16
FORMAT_NAME: Final = "points/0"
# The category byte is an index into the manifest's category list.
MAX_CATEGORIES: Final = 256
# A float32 that overflows becomes infinity, which the decoder rejects; refuse it here first.
FLOAT32_MAX: Final = 3.4028234663852886e38

_HEADER: Final = struct.Struct("<4sHHII")


class PointsEncodingError(ValueError):
    """Raised when rows cannot be written as points version 0."""


@dataclass(frozen=True, slots=True)
class Point:
    x: float
    y: float
    category: int


def encoded_length(row_count: int) -> int:
    return HEADER_LENGTH + 9 * row_count


def encode_points(points: Sequence[Point]) -> bytes:
    n = len(points)
    for i, p in enumerate(points):
        for axis, value in (("x", p.x), ("y", p.y)):
            if not math.isfinite(value) or abs(value) > FLOAT32_MAX:
                raise PointsEncodingError(f"row {i}: {axis} = {value!r} is not a finite float32")
        if not 0 <= p.category < MAX_CATEGORIES:
            raise PointsEncodingError(f"row {i}: category {p.category} does not fit in one byte")

    header = _HEADER.pack(MAGIC, VERSION, HEADER_LENGTH, n, 0)
    xs = struct.pack(f"<{n}f", *(p.x for p in points))
    ys = struct.pack(f"<{n}f", *(p.y for p in points))
    categories = bytes(p.category for p in points)
    out = header + xs + ys + categories
    assert len(out) == encoded_length(n)  # noqa: S101 -- an internal invariant, not input checking
    return out


# --- version 1: the same layout, and NaN for a protein with no position -------
#
# Specification: docs/formats/points-v1.md. A version 0 reader refuses NaN, so
# it can never draw an unplaced protein at a made-up position.

VERSION_1: Final = 1
FORMAT_NAME_V1: Final = "points/1"
# The one NaN a writer uses: positive, quiet, no payload.
UNPLACED_BITS: Final = 0x7FC00000


@dataclass(frozen=True, slots=True)
class MapPoint:
    """A row of points version 1: a position, or None for both x and y when there is none."""

    x: float | None
    y: float | None
    category: int


def encode_points_v1(points: Sequence[MapPoint]) -> bytes:
    n = len(points)
    xs: list[bytes] = []
    ys: list[bytes] = []
    nan = struct.pack("<I", UNPLACED_BITS)
    for i, p in enumerate(points):
        if (p.x is None) != (p.y is None):
            raise PointsEncodingError(f"row {i}: x and y must both be present or both absent")
        if not 0 <= p.category < MAX_CATEGORIES:
            raise PointsEncodingError(f"row {i}: category {p.category} does not fit in one byte")
        if p.x is None or p.y is None:
            xs.append(nan)
            ys.append(nan)
            continue
        for axis, value in (("x", p.x), ("y", p.y)):
            if not math.isfinite(value) or abs(value) > FLOAT32_MAX:
                raise PointsEncodingError(f"row {i}: {axis} = {value!r} is not a finite float32")
        xs.append(struct.pack("<f", p.x))
        ys.append(struct.pack("<f", p.y))
    header = _HEADER.pack(MAGIC, VERSION_1, HEADER_LENGTH, n, 0)
    out = header + b"".join(xs) + b"".join(ys) + bytes(p.category for p in points)
    assert len(out) == encoded_length(n)  # noqa: S101 -- an internal invariant, not input checking
    return out
