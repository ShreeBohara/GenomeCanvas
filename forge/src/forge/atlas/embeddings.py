"""UniProt's ProtT5 embeddings: read them, account for every protein, make them exact integers.

UniProt publishes one 1,024-value ProtT5 vector per protein, in half precision,
for the human reference proteome's one-protein-per-gene set, leaving out
sequences over 12,000 residues (its README). A reviewed protein outside that set
has no vector. Each protein without one gets a reason, worked out from the
pinned files themselves, and is never given a vector or a position.

Every later number the build writes comes from these vectors through integer
arithmetic only. A half-precision value times 2^24 is always a whole number, so
the conversion is exact, and integer sums give the same answer on every
processor. That is what keeps the compact vectors byte-identical on macOS and
Linux, where floating-point libraries differ in the last bit.
"""

from __future__ import annotations

import gzip
import hashlib
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

import h5py
import numpy as np
import numpy.typing as npt

EMBEDDINGS_ARTIFACT: Final = "uniprot_human_embeddings"
PROTEOME_ARTIFACT: Final = "uniprot_human_proteome"
DIMENSION: Final = 1024
VECTOR_BYTES: Final = 2 * DIMENSION
# UniProt's README: "Protein sequences longer than 12k residues are excluded".
LENGTH_LIMIT: Final = 12_000
# Smallest positive half-precision value is 2^-24, so this scale makes every value whole.
EXACT_SCALE: Final = 2**24

REASON_TOO_LONG: Final = "longer_than_12000"
REASON_NOT_IN_SET: Final = "not_in_gene_set"
REASON_UNEXPLAINED: Final = "unexplained"
REASON_WORDS: Final[Mapping[str, str]] = {
    REASON_TOO_LONG: (
        "Longer than 12,000 residues. UniProt computes no embedding for sequences this long, "
        "so this protein has no place on the similarity map."
    ),
    REASON_NOT_IN_SET: (
        "Not in the human reference proteome's one-protein-per-gene set, which is the set "
        "UniProt computed embeddings for, so this protein has no place on the similarity map."
    ),
    REASON_UNEXPLAINED: (
        "In the set UniProt embeds, yet missing from the embeddings file, for a reason the "
        "file does not give. This protein has no place on the similarity map."
    ),
}

Int64Matrix = npt.NDArray[np.int64]


class EmbeddingError(ValueError):
    """The file holds something other than one 1,024-value half-precision vector per key."""


def read_embeddings(path: Path, accessions: Iterable[str]) -> dict[str, bytes]:
    """The raw little-endian half-precision bytes of each wanted accession that the file holds."""
    found: dict[str, bytes] = {}
    with h5py.File(path, "r") as handle:
        for accession in accessions:
            if accession not in handle:
                continue
            dataset = handle[accession]
            if tuple(dataset.shape) != (DIMENSION,) or str(dataset.dtype) != "float16":
                raise EmbeddingError(
                    f"{accession}: shape {tuple(dataset.shape)} and type {dataset.dtype}, "
                    f"not ({DIMENSION},) float16"
                )
            values = np.asarray(dataset[()], dtype="<f2")
            found[accession] = values.tobytes()
    return found


def count_embeddings(path: Path) -> int:
    with h5py.File(path, "r") as handle:
        return len(handle)


def read_proteome_accessions(path: Path) -> set[str]:
    """Accessions in a gzipped UniProt FASTA file, from headers like `>sp|P04637|P53_HUMAN`."""
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        return {line.split("|", 2)[1] for line in handle if line.startswith(">")}


def vector_sha256(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def exact_integers(raws: Sequence[bytes]) -> Int64Matrix:
    """Each vector as whole numbers: value x 2^24, exactly, one row per vector."""
    if any(len(r) != VECTOR_BYTES for r in raws):
        raise EmbeddingError(f"every vector must be {VECTOR_BYTES} bytes")
    halves = np.frombuffer(b"".join(raws), dtype="<f2").reshape(len(raws), DIMENSION)
    if not np.isfinite(halves).all():
        raise EmbeddingError("a vector holds NaN or infinity")
    scaled = halves.astype(np.float64) * EXACT_SCALE
    as_int = scaled.astype(np.int64)
    if not np.array_equal(as_int.astype(np.float64), scaled):
        raise EmbeddingError("a value did not convert to a whole number exactly")
    return as_int


@dataclass(frozen=True, slots=True)
class Coverage:
    accession: str
    embedded: bool
    vector_sha256: str | None
    reason_code: str | None
    reason: str | None
    same_gene_embedded: tuple[str, ...]


def coverage(
    proteins: Sequence[tuple[str, int, str | None]],
    vectors: Mapping[str, bytes],
    gene_set: set[str],
) -> list[Coverage]:
    """One row per protein: its vector's hash, or why it has none.

    `proteins` holds (accession, length, gene symbol) for every reviewed protein.
    The reason is decided from the pinned files alone: the proteome's
    one-protein-per-gene list and the protein's length.
    """
    by_gene: dict[str, list[str]] = {}
    for accession, _, gene in proteins:
        if gene is not None and accession in vectors:
            by_gene.setdefault(gene, []).append(accession)
    rows: list[Coverage] = []
    for accession, length, gene in proteins:
        raw = vectors.get(accession)
        if raw is not None:
            rows.append(Coverage(accession, True, vector_sha256(raw), None, None, ()))
            continue
        if accession in gene_set and length > LENGTH_LIMIT:
            code = REASON_TOO_LONG
        elif accession not in gene_set:
            code = REASON_NOT_IN_SET
        else:
            code = REASON_UNEXPLAINED
        siblings = tuple(sorted(by_gene.get(gene, []))) if gene is not None else ()
        rows.append(Coverage(accession, False, None, code, REASON_WORDS[code], siblings))
    return rows
