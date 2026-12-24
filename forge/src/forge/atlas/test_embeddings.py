from __future__ import annotations

import numpy as np
import pytest

from forge.atlas.embeddings import (
    REASON_NOT_IN_SET,
    REASON_TOO_LONG,
    REASON_UNEXPLAINED,
    EmbeddingError,
    coverage,
    exact_integers,
    vector_sha256,
)


def _raw(values: list[float]) -> bytes:
    padded = values + [0.0] * (1024 - len(values))
    return np.array(padded, dtype="<f2").tobytes()


def test_half_precision_values_become_exact_whole_numbers() -> None:
    smallest = float(np.float16(2.0**-24))
    matrix = exact_integers([_raw([smallest, -1.08984375, 0.1, 0.7216796875])])
    assert matrix.dtype == np.int64
    assert matrix[0, 0] == 1
    assert matrix[0, 1] == -18_284_544
    # 0.1 is not exact in half precision; its stored value times 2^24 is.
    assert matrix[0, 2] == int(float(np.float16(0.1)) * 2**24)
    assert matrix[0, 4:].sum() == 0


def test_a_vector_of_the_wrong_size_or_with_nan_is_refused() -> None:
    with pytest.raises(EmbeddingError):
        exact_integers([b"\x00" * 10])
    with pytest.raises(EmbeddingError):
        exact_integers([_raw([float("nan")])])


def test_every_protein_without_a_vector_gets_the_reason_the_files_support() -> None:
    proteins = [
        ("P1", 300, "GENEA"),  # embedded
        ("P2", 34350, "TTN"),  # in the gene set, too long
        ("P3", 156, "GENEA"),  # second protein of an embedded gene, not in the set
        ("P4", 200, None),  # in the set, short, missing: unexplained
    ]
    vectors = {"P1": _raw([0.5])}
    rows = {r.accession: r for r in coverage(proteins, vectors, {"P1", "P2", "P4"})}
    assert rows["P1"].embedded
    assert rows["P1"].reason_code is None
    assert rows["P1"].vector_sha256 == vector_sha256(vectors["P1"])
    assert rows["P2"].reason_code == REASON_TOO_LONG
    assert rows["P3"].reason_code == REASON_NOT_IN_SET
    assert rows["P3"].same_gene_embedded == ("P1",)
    assert rows["P4"].reason_code == REASON_UNEXPLAINED
    assert all(r.reason for r in rows.values() if not r.embedded)
