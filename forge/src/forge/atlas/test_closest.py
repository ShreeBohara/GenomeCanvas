"""The ten closest: exact order, the file's bytes, and checks that notice a wrong list."""

from __future__ import annotations

import hashlib
import json
import struct

import numpy as np
import pytest

from forge.atlas.closest import (
    BLOCK,
    CLOSEST,
    COUNT,
    NO_PROTEIN,
    closest,
    closest_files,
)
from forge.atlas.embeddings import DIMENSION, EmbeddingError
from forge.pipeline.arrow import build_table


def _vectors(rows: int, seed: int) -> np.ndarray:
    return np.random.default_rng(seed).integers(-(2**22), 2**22, size=(rows, DIMENSION))


def test_every_list_is_the_exact_order_of_whole_number_cosines() -> None:
    exact = _vectors(60, 1)
    # Three copies of one direction, so that ties have to go by row.
    exact[7] = exact[3] * 2
    exact[9] = exact[3]
    found = closest(exact)
    for i, ten in enumerate(found):
        dots = exact.astype(object) @ exact[i].astype(object)
        norm = [int(np.dot(v.astype(object), v.astype(object))) for v in exact]
        cosine = [int(d) / (norm[i] * n) ** 0.5 for d, n in zip(dots, norm, strict=True)]
        order = sorted((j for j in range(60) if j != i), key=lambda j: (-round(cosine[j], 12), j))
        assert [c.row for c in ten] == order[:COUNT]
        for c in ten:
            assert abs(c.similarity / 10_000 - cosine[c.row]) <= 0.5e-4 + 1e-9
    assert [c.row for c in found[3][:2]] == [7, 9]
    assert found[3][0].similarity == 10_000


def test_a_difference_too_small_for_single_precision_still_decides_the_order() -> None:
    exact = np.zeros((3, DIMENSION), dtype=np.int64)
    exact[0, 0] = 2**24
    exact[1, 0], exact[1, 1] = 2**24, 1001
    exact[2, 0], exact[2, 1] = 2**24, 1000
    as_single = (exact / np.linalg.norm(exact, axis=1)[:, None]).astype(np.float32)
    assert as_single[1] @ as_single[0] == as_single[2] @ as_single[0]
    assert [c.row for c in closest(exact)[0]] == [2, 1]


def test_few_proteins_have_short_lists_and_a_zero_vector_is_refused() -> None:
    assert [len(ten) for ten in closest(_vectors(4, 2))] == [3, 3, 3, 3]
    assert closest(_vectors(1, 2)) == [[]]
    exact = _vectors(4, 2)
    exact[2] = 0
    with pytest.raises(EmbeddingError):
        closest(exact)


def test_the_pack_has_one_record_per_row_and_a_digest_per_block() -> None:
    accessions = [f"P{i:05d}" for i in range(BLOCK + 2)]
    table = build_table(
        CLOSEST,
        {
            "accession": ["P00001", "P00001", "P00257"],
            "rank": [1, 2, 1],
            "closest": ["P00257", "P00000", "P00001"],
            "similarity": [0.9876, -0.0123, 0.9876],
        },
    )
    written = closest_files({"closest_proteins": table}, accessions)
    files = {key: (data, fmt) for key, data, _, fmt in written}
    pack, pack_format = files["closest-pack"]
    directory = json.loads(files["closest"][0])
    assert pack_format == "closest-pack/1"
    assert len(pack) == 60 * len(accessions)
    empty = [NO_PROTEIN] * COUNT + [0] * COUNT
    assert list(struct.unpack_from("<10I10h", pack, 0)) == empty
    assert list(struct.unpack_from("<10I10h", pack, 60)) == (
        [257, 0] + [NO_PROTEIN] * 8 + [9876, -123] + [0] * 8
    )
    assert struct.unpack_from("<I", pack, 60 * 257) == (1,)
    assert directory["format"] == "closest-directory/1"
    assert directory["kind"] == "predicted"
    assert directory["blocks"] == [
        hashlib.sha256(pack[: 60 * BLOCK]).hexdigest(),
        hashlib.sha256(pack[60 * BLOCK :]).hexdigest(),
    ]
