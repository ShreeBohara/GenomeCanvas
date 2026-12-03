"""Write deterministic accession-aligned block indices and the source-frame record pack."""

from __future__ import annotations

import hashlib
import io
import json
from collections.abc import Iterator, Mapping, Sequence

from forge.pipeline.arrow import Table
from forge.structures.tables import BACKBONES, COVERAGE, MODELS

INDEX_FORMAT = "structure-index/1"
PACK_FORMAT = "backbones/1"
BLOCK_SIZE = 256
PAGE_COLUMNS = (
    "accession",
    "fragment",
    "start",
    "end",
    "sequence_match",
    "sequence_note",
    "mean_plddt",
    "confidence_counts",
    "secondary_counts",
    "sha256",
    "origin",
    "sequence_version_date",
)


def _rows(table: Table, columns: Sequence[str]) -> Iterator[dict[str, object]]:
    for batch in table.raw.select(columns).to_batches(max_chunksize=128):
        yield from batch.to_pylist()


def structure_files(
    tables: Mapping[str, Table], accessions: Sequence[str]
) -> Iterator[tuple[str, bytes, str, str]]:
    """Yield (manifest key, file bytes, extension, format); check packed record integrity."""
    pack = io.BytesIO()
    models = _rows(tables[MODELS.name], PAGE_COLUMNS)
    records = _rows(tables[BACKBONES.name], ("accession", "fragment", "record"))
    blocks = []
    coverage = _rows(tables[COVERAGE.name], ("accession", "status", "reason", "model_count"))
    for index, (accession, cover) in enumerate(zip(accessions, coverage, strict=True)):
        if cover["accession"] != accession:
            raise ValueError("structure coverage differs from atlas row order")
        count = cover.pop("model_count")
        if not isinstance(count, int):
            raise ValueError("invalid model count")
        pieces = []
        for fragment in range(1, count + 1):
            model, trace = next(models, None), next(records, None)
            if (
                model is None
                or trace is None
                or (model.pop("accession"), model["fragment"]) != (accession, fragment)
                or (trace["accession"], trace["fragment"]) != (accession, fragment)
            ):
                raise ValueError(f"{accession}: mismatched model and backbone keys")
            data = trace["record"]
            start, end = model["start"], model["end"]
            if (
                not isinstance(data, bytes)
                or not isinstance(start, int)
                or not isinstance(end, int)
                or len(data) != 14 * (end - start + 1)
                or hashlib.sha256(data).hexdigest() != model["sha256"]
            ):
                raise ValueError(f"{accession}: corrupt backbone record")
            pieces.append({**model, "offset": pack.tell(), "bytes": len(data)})
            pack.write(data)
        blocks.append({**cover, "models": pieces})
        if len(blocks) == BLOCK_SIZE or index + 1 == len(accessions):
            first = index + 1 - len(blocks)
            body = {"format": INDEX_FORMAT, "first_row": first, "rows": blocks}
            data = (
                json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n"
            ).encode()
            yield f"structure-{first // BLOCK_SIZE}", data, "json", INDEX_FORMAT
            blocks = []
    if next(models, None) is not None or next(records, None) is not None:
        raise ValueError("trailing models or backbone records")
    yield "backbones", pack.getvalue(), "bin", PACK_FORMAT
