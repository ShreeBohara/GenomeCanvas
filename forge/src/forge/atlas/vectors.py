"""The compact vectors format, version 0. The specification is `docs/formats/vectors-q8-v0.md`.

Little-endian throughout:

    offset      size        field
    0           4           magic, the ASCII bytes "GCVQ"
    4           2           format version, uint16, 0
    6           2           header length in bytes, uint16, 16
    8           4           row count n, uint32
    12          2           values per vector d, uint16
    14          2           reserved, uint16, 0
    16          m           presence bits, m = ceil(n / 8) rounded up to a multiple of 4
    16 + m      n x d       one signed byte per value, row after row

Bit i % 8 of byte i // 8 (least significant first) is 1 when row i has a vector.
A row without one is d zero bytes, which a reader must skip, never compare.
"""

from __future__ import annotations

import struct
from collections.abc import Sequence
from typing import Final

MAGIC: Final = b"GCVQ"
VERSION: Final = 0
HEADER_LENGTH: Final = 16
FORMAT_NAME: Final = "vectors-q8/0"
_HEADER: Final = struct.Struct("<4sHHIHH")


class VectorsEncodingError(ValueError):
    """Raised when rows cannot be written as compact vectors version 0."""


def presence_length(row_count: int) -> int:
    return ((row_count + 7) // 8 + 3) // 4 * 4


def encoded_length(row_count: int, dimension: int) -> int:
    return HEADER_LENGTH + presence_length(row_count) + row_count * dimension


def encode_vectors(rows: Sequence[bytes | None], dimension: int) -> bytes:
    """`rows[i]` is row i's `dimension` signed bytes, or None when it has no vector."""
    n = len(rows)
    bits = bytearray(presence_length(n))
    body = bytearray()
    for i, row in enumerate(rows):
        if row is None:
            body += bytes(dimension)
            continue
        if len(row) != dimension:
            raise VectorsEncodingError(f"row {i}: {len(row)} bytes, not {dimension}")
        if not any(row):
            raise VectorsEncodingError(f"row {i}: a present vector may not be all zeros")
        bits[i >> 3] |= 1 << (i & 7)
        body += row
    out = _HEADER.pack(MAGIC, VERSION, HEADER_LENGTH, n, dimension, 0) + bytes(bits) + bytes(body)
    assert len(out) == encoded_length(n, dimension)  # noqa: S101 -- an internal invariant
    return out
