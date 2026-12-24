from __future__ import annotations

import pytest

from forge.atlas.vectors import VectorsEncodingError, encode_vectors, encoded_length

# The worked example in docs/formats/vectors-q8-v0.md.
WORKED_EXAMPLE = "474356510000100003000000040000000500000001fe037f0000000081000005"


def test_the_worked_example_in_the_specification() -> None:
    rows = [bytes([1, 0xFE, 3, 0x7F]), None, bytes([0x81, 0, 0, 5])]
    assert encode_vectors(rows, 4).hex() == WORKED_EXAMPLE


def test_presence_bits_are_padded_to_four_bytes() -> None:
    assert encoded_length(9, 2) == 16 + 4 + 18
    assert encoded_length(33, 1) == 16 + 8 + 33


def test_bad_rows_are_refused() -> None:
    with pytest.raises(VectorsEncodingError):
        encode_vectors([bytes(3)], 4)
    with pytest.raises(VectorsEncodingError):
        encode_vectors([bytes(4)], 4)
