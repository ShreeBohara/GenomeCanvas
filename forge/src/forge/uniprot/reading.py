"""Accession-aligned byte ranges for reading the pinned UniProt annotations."""

from __future__ import annotations

import gzip
import hashlib
import io
import json
from collections.abc import Iterator, Mapping, Sequence
from itertools import groupby

from forge.pipeline.arrow import Table

BLOCK = 256
MAX_PACK_BYTES = 96 * 1024 * 1024
MAX_RECORD_BYTES = 16 * 1024 * 1024
TABLES = ("comments", "subcellular_locations", "diseases", "keywords", "features")


def _groups(table: Table) -> Iterator[tuple[str, list[dict[str, object]]]]:
    def rows() -> Iterator[dict[str, object]]:
        for batch in table.raw.to_batches(max_chunksize=512):
            yield from batch.to_pylist()

    for accession, group in groupby(rows(), key=lambda row: str(row["accession"])):
        selected = []
        for row in group:
            if table.schema.name == "comments" and row["type"] not in (
                "function",
                "subcellular location",
                "disease",
            ):
                continue
            # Keep the source fields, including uncertain positions and absent residues.
            # The evidence kind mapping awaits review; the reader sees actual ECO codes.
            selected.append(
                {
                    k: v
                    for k, v in row.items()
                    if k not in ("accession", "evidence_kind") and v is not None
                }
            )
        yield accession, selected


def _json(value: object) -> bytes:
    return (
        json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n"
    ).encode()


def curated_files(
    tables: Mapping[str, Table], accessions: Sequence[str]
) -> Iterator[tuple[str, bytes, str, str]]:
    groups = {name: _groups(tables[name]) for name in TABLES}
    current = {name: next(stream, None) for name, stream in groups.items()}
    identities = tables["proteins"].raw.select(["accession", "entry_version"]).to_pylist()
    pack = io.BytesIO()
    payload = io.BytesIO()
    pack_id = 0
    index = []
    blocks = []
    for i, (accession, identity) in enumerate(zip(accessions, identities, strict=True)):
        if identity["accession"] != accession:
            raise ValueError("annotation identities disagree with atlas order")
        record: dict[str, object] = {**identity, "format": "curated-record/1"}
        for name, group in current.items():
            if group is not None and group[0] < accession:
                raise ValueError(f"unmatched {name} accession {group[0]}")
            if group is not None and group[0] == accession:
                record[name] = group[1]
                current[name] = next(groups[name], None)
            else:
                record[name] = []
        data = _json(record)
        if len(data) > MAX_RECORD_BYTES:
            raise ValueError(f"{accession}: annotation record exceeds reader limit")
        encoded = io.BytesIO()
        # GzipFile writes OS=255, no filename, and an explicit zero mtime on every platform.
        with gzip.GzipFile(fileobj=encoded, mode="wb", compresslevel=6, mtime=0) as stream:
            stream.write(data)
        compressed = encoded.getvalue()
        index.append(
            [
                accession,
                payload.tell(),
                len(compressed),
                hashlib.sha256(compressed).hexdigest(),
                len(data),
            ]
        )
        payload.write(compressed)
        if len(index) == BLOCK or i + 1 == len(accessions):
            block = i // BLOCK
            header = _json({"format": "curated-index/1", "first_row": block * BLOCK, "rows": index})
            size = len(header) + payload.tell()
            if size > MAX_PACK_BYTES:
                raise ValueError("one annotation block exceeds pack size")
            if pack.tell() + size > MAX_PACK_BYTES:
                yield f"annotations-{pack_id}", pack.getvalue(), "bin", "curated-pack/1"
                pack = io.BytesIO()
                pack_id += 1
            blocks.append([pack_id, pack.tell(), len(header), hashlib.sha256(header).hexdigest()])
            pack.write(header)
            pack.write(payload.getvalue())
            index = []
            payload = io.BytesIO()
    if any(group is not None for group in current.values()):
        raise ValueError("trailing annotation rows")
    if pack.tell():
        yield f"annotations-{pack_id}", pack.getvalue(), "bin", "curated-pack/1"
    codes = {
        r["code"]: r["label"]
        for r in tables["evidence_codes"].raw.select(["code", "label"]).to_pylist()
    }
    yield (
        "curated",
        _json({"format": "curated-directory/1", "blocks": blocks, "evidence": codes}),
        "json",
        "curated-directory/1",
    )
