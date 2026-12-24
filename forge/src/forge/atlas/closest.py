"""Each protein's ten closest by its whole embedding, and the file that holds them.

The map is flat and keeps only about half of these neighbours next to each other, so a
reader who wants the proteins most like one has to be told them. Closeness is the cosine
similarity of the ProtT5 vectors as UniProt publishes them, all 1,024 values.

Comparing every pair exactly is slow, and comparing them in floating point can order two
near-equal proteins differently on another machine. So floating point only proposes: it
keeps every protein that could be among the ten given the largest error it can make, and
whole-number arithmetic then orders those. Equal similarities go by accession.

The file, format closest-pack/1, is one record of 60 bytes for each row of the release:
ten rows as uint32, closest first, then their ten similarities as int16 in
ten-thousandths, little-endian. A slot with no protein holds 0xFFFFFFFF and 0. The
directory lists the SHA-256 of each block of 256 records, so a reader can check the one
block it fetched. The specification is `docs/formats/closest-1.md`.
"""

from __future__ import annotations

import hashlib
import json
import struct
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass
from math import isqrt
from typing import Final

import numpy as np

from forge.atlas import embeddings
from forge.atlas.embeddings import DIMENSION, Int64Matrix
from forge.pipeline import sql
from forge.pipeline.arrow import Table, build_table
from forge.pipeline.schema import Column, TableSchema
from forge.pipeline.stage import (
    Check,
    CheckContext,
    CheckOutcome,
    Stage,
    StageInputs,
    StageOutput,
    failing,
    passing,
)

COUNT: Final = 10
SCALE: Final = 10_000
BLOCK: Final = 256
NO_PROTEIN: Final = 0xFFFFFFFF
DIRECTORY_FORMAT: Final = "closest-directory/1"
PACK_FORMAT: Final = "closest-pack/1"
METHOD: Final = (
    "Cosine similarity of UniProt's ProtT5 vectors, all 1,024 values, against every other "
    "protein that has one."
)
_RECORD: Final = struct.Struct(f"<{COUNT}I{COUNT}h")
# A sum of 1,024 single-precision products of unit vectors is within 6.2e-5 of the exact
# one (1024 x 2^-24, and the rounding of the vectors). Two of them differ by at most twice that.
_MARGIN: Final = np.float32(2e-4)
_ROWS_AT_ONCE: Final = 512
# How many of the closest the map's own compact vectors must also find. They keep 92% on the
# whole proteome, so a file shifted by one protein falls far below.
_AGREEMENT: Final = 0.8
_CHECKED: Final = 200

CLOSEST: Final = TableSchema(
    name="closest_proteins",
    description="The ten proteins whose whole ProtT5 vectors are most similar to each embedded "
    "protein's, closest first. The map keeps only about half of them nearby.",
    sources=("uniprot",),
    key=("accession", "rank"),
    columns=(
        Column("accession", "string", "The protein's primary UniProtKB accession.", "identifier"),
        Column("rank", "int32", "1 for the closest protein, up to 10.", "predicted"),
        Column("closest", "string", "The accession of the protein at this rank.", "predicted"),
        Column(
            "similarity",
            "float64",
            "Cosine similarity of the two vectors, rounded to four decimals; 1 is the same "
            "direction. Computed in whole numbers.",
            "predicted",
        ),
    ),
)


@dataclass(frozen=True, slots=True)
class Closest:
    row: int
    similarity: int
    """In ten-thousandths."""


def _ten_thousandths(dot: int, norms: int) -> int:
    """`dot` over the square root of `norms`, times 10,000, rounded, halves away from zero."""
    size = (isqrt(4 * SCALE * SCALE * dot * dot // norms) + 1) // 2
    return size if dot >= 0 else -size


def closest(exact: Int64Matrix) -> list[list[Closest]]:
    """For each row of whole-number vectors, the ten other rows most similar to it."""
    n = len(exact)
    count = min(COUNT, n - 1)
    if count < 1:
        return [[] for _ in range(n)]
    if float(np.abs(exact).max()) ** 2 * DIMENSION >= 2.0**63:
        raise embeddings.EmbeddingError("vectors too large to multiply exactly")
    norms = [int(v) for v in np.einsum("ij,ij->i", exact, exact)]
    if not all(norms):
        raise embeddings.EmbeddingError("a vector of zeros has no direction to compare")
    unit = (exact / np.sqrt(np.array(norms, dtype=np.float64))[:, None]).astype(np.float32)
    found: list[list[Closest]] = []
    for start in range(0, n, _ROWS_AT_ONCE):
        near = unit[start : start + _ROWS_AT_ONCE] @ unit.T
        for i, row in enumerate(near, start):
            row[i] = -np.inf
            tenth = np.partition(row, n - count)[n - count]
            others = np.flatnonzero(row >= tenth - _MARGIN)
            dots = [int(d) for d in exact[others] @ exact[i]]
            # dot / sqrt(norm) orders them; its square, with the sign kept, does too.
            ranked = sorted(
                (-(d * abs(d) << 64) // norms[o], int(o), d)
                for o, d in zip(others, dots, strict=True)
            )
            found.append(
                [Closest(o, _ten_thousandths(d, norms[i] * norms[o])) for _, o, d in ranked[:count]]
            )
    return found


def _run(inputs: StageInputs) -> StageOutput:
    accessions = [
        str(a) for (a,) in sql.rows({"p": inputs.table("proteins")}, "select accession from p")
    ]
    path = inputs.artifact(embeddings.EMBEDDINGS_ARTIFACT)
    vectors = embeddings.read_embeddings(path, accessions)
    embedded = sorted(vectors)
    found = closest(embeddings.exact_integers([vectors[a] for a in embedded]))
    rows = [
        (accession, rank, embedded[c.row], c.similarity / SCALE)
        for accession, ten in zip(embedded, found, strict=True)
        for rank, c in enumerate(ten, 1)
    ]
    table = build_table(
        CLOSEST,
        {name: [r[i] for r in rows] for i, name in enumerate(CLOSEST.column_names)},
    )
    return StageOutput(
        tables={CLOSEST.name: table}, report={"proteins": len(embedded), "rows": len(rows)}
    )


def _ten_for_every_protein(context: CheckContext) -> CheckOutcome:
    tables = {"c": context.table(CLOSEST.name), "e": context.table("embedding_coverage")}
    embedded = sql.count(tables, "select count(*) from e where embedded")
    expected = min(COUNT, embedded - 1)
    bad = sql.rows(
        tables,
        "select e.accession from (select accession from e where embedded) e "
        "full join c using (accession) left join (select accession from e where embedded) o "
        "on o.accession = c.closest group by e.accession "
        "having e.accession is null or count(c.closest) <> ? or count(o.accession) <> ? "
        "or count(distinct c.closest) <> ? or bool_or(c.closest = e.accession) "
        "or max(c.rank) <> ? order by 1 limit 5".replace("?", str(expected)),
    )
    if bad:
        return failing(
            f"proteins without {expected} others that are on the map", [r[0] for r in bad]
        )
    return passing(f"{expected} closest others for each of {embedded} proteins")


def _closest_first(context: CheckContext) -> CheckOutcome:
    bad = sql.rows(
        {"c": context.table(CLOSEST.name)},
        "select accession from (select accession, similarity, lag(similarity) over "
        "(partition by accession order by rank) as before from c) "
        "where similarity > before or similarity > 1 or similarity < -1 order by 1 limit 5",
    )
    if bad:
        return failing("similarities out of order or out of range", [r[0] for r in bad])
    return passing("every list runs from the most similar to the least")


def _both_ways_the_same(context: CheckContext) -> CheckOutcome:
    bad = sql.rows(
        {"c": context.table(CLOSEST.name)},
        "select a.accession from c a join c b on a.closest = b.accession "
        "and b.closest = a.accession where a.similarity <> b.similarity order by 1 limit 5",
    )
    if bad:
        return failing("pairs whose similarity depends on which is asked", [r[0] for r in bad])
    return passing("two proteins in each other's list have one similarity")


def _compact_vectors_agree(context: CheckContext) -> CheckOutcome:
    """The browser's compact vectors, made by another stage, must find most of the same."""
    compact = context.table("compact_vectors")
    accessions = [str(a) for a in compact.column("accession")]
    raw = b"".join(v for v in compact.column("vector") if isinstance(v, bytes))
    vectors = np.frombuffer(raw, dtype=np.int8).reshape(len(accessions), -1).astype(np.float64)
    vectors /= np.linalg.norm(vectors, axis=1)[:, None]
    listed: dict[str, set[str]] = {}
    for accession, other in sql.rows(
        {"c": context.table(CLOSEST.name)}, "select accession, closest from c"
    ):
        listed.setdefault(str(accession), set()).add(str(other))
    asked = range(0, len(accessions), max(1, len(accessions) // _CHECKED))
    kept = total = 0
    for i in asked:
        near = vectors @ vectors[i]
        near[i] = -np.inf
        ten = listed.get(accessions[i], set())
        kept += len(ten & {accessions[j] for j in np.argsort(-near)[: len(ten)]})
        total += len(ten)
    share = kept / total if total else 0.0
    found = f"the compact vectors find {share:.0%} of the ten closest of {len(asked)} proteins"
    return passing(found) if share >= _AGREEMENT else failing(found, [])


CLOSEST_STAGE: Final = Stage(
    name="closest",
    version=1,
    sources=("uniprot",),
    artifacts=(embeddings.EMBEDDINGS_ARTIFACT,),
    # The checks compare the lists with the last two.
    inputs=("proteins", "embedding_coverage", "compact_vectors"),
    outputs=(CLOSEST,),
    run=_run,
    checks=(
        Check(
            "closest_proteins: ten others on the map for every protein on it",
            CLOSEST.name,
            "A protein whose list is short, names itself, or names one that has no vector.",
            "error",
            _ten_for_every_protein,
        ),
        Check(
            "closest_proteins: the closest comes first",
            CLOSEST.name,
            "A list a reader would take in the wrong order.",
            "error",
            _closest_first,
        ),
        Check(
            "closest_proteins: a pair has one similarity",
            CLOSEST.name,
            "Two pages that give two numbers for the same pair of proteins.",
            "error",
            _both_ways_the_same,
        ),
        Check(
            "closest_proteins: the compact vectors find most of the same proteins",
            CLOSEST.name,
            "Lists given to the wrong protein, for example shifted by one row.",
            "error",
            _compact_vectors_agree,
        ),
    ),
)


def closest_files(
    tables: Mapping[str, Table], accessions: Sequence[str]
) -> Iterator[tuple[str, bytes, str, str]]:
    """The pack and its directory, one record per row of the release."""
    row_of = {accession: i for i, accession in enumerate(accessions)}
    rows = [[NO_PROTEIN] * COUNT for _ in accessions]
    similarities = [[0] * COUNT for _ in accessions]
    for accession, rank, other, similarity in sql.rows(
        {"c": tables[CLOSEST.name]}, "select accession, rank, closest, similarity from c"
    ):
        row, slot = row_of[str(accession)], int(str(rank)) - 1
        rows[row][slot] = row_of[str(other)]
        similarities[row][slot] = round(float(str(similarity)) * SCALE)
    records = [_RECORD.pack(*r, *s) for r, s in zip(rows, similarities, strict=True)]
    blocks = [b"".join(records[i : i + BLOCK]) for i in range(0, len(records), BLOCK)]
    directory = {
        "blocks": [hashlib.sha256(block).hexdigest() for block in blocks],
        "count": COUNT,
        "format": DIRECTORY_FORMAT,
        "kind": "predicted",
        "method": METHOD,
        "rows_per_block": BLOCK,
        "similarity_scale": SCALE,
    }
    yield (
        "closest",
        (json.dumps(directory, separators=(",", ":"), sort_keys=True) + "\n").encode(),
        "json",
        DIRECTORY_FORMAT,
    )
    yield "closest-pack", b"".join(blocks), "bin", PACK_FORMAT
