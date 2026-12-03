"""Compare every browser-readable UniProt record to the edition's original Parquet rows."""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from collections import Counter
from collections.abc import Iterator
from itertools import groupby
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

SECTIONS = ("comments", "subcellular_locations", "diseases", "keywords", "features")
COMMENT_TYPES = {"function", "disease", "subcellular location"}


def require(value: bool, what: str) -> None:
    if not value:
        raise ValueError(what)


def fingerprint(rows: list[dict[str, Any]]) -> bytes:
    return hashlib.sha256(
        json.dumps(rows, sort_keys=True, ensure_ascii=False).encode()
    ).digest()


def table_rows(folder: Path, name: str) -> Iterator[dict[str, Any]]:
    (file,) = folder.glob(f"{name}.*.parquet")
    for batch in pq.ParquetFile(file).iter_batches(batch_size=2048):
        yield from batch.to_pylist()


def source_hashes(folder: Path, section: str) -> dict[str, bytes]:
    result = {}
    for accession, group in groupby(
        table_rows(folder, section), key=lambda row: row["accession"]
    ):
        require(
            accession not in result, f"noncontiguous {section} rows for {accession}"
        )
        rows = [
            {
                k: v
                for k, v in row.items()
                if v is not None and k not in {"accession", "evidence_kind"}
            }
            for row in group
            if section != "comments" or row["type"] in COMMENT_TYPES
        ]
        result[accession] = fingerprint(rows)
    return result


def audit(edition: Path, tables: Path) -> None:
    files = json.loads((edition / "manifest.json").read_bytes())["files"]
    expected = {s: source_hashes(tables, s) for s in SECTIONS}
    identities = [
        (p["accession"], p["entry_version"]) for p in table_rows(tables, "proteins")
    ]
    codes = {r["code"]: r["label"] for r in table_rows(tables, "evidence_codes")}
    directory = json.loads((edition / files["curated"]["path"]).read_bytes())
    require(directory["evidence"] == codes, "evidence code dictionary differs")
    totals: Counter[str] = Counter()
    covered: Counter[str] = Counter()
    empty = fingerprint([])
    row = 0
    for pack, offset, index_size, index_digest in directory["blocks"]:
        with (edition / files[f"annotations-{pack}"]["path"]).open("rb") as stream:
            stream.seek(offset)
            index = stream.read(index_size)
            require(hashlib.sha256(index).hexdigest() == index_digest, "index digest")
            block = json.loads(index)
            require(block["first_row"] == row, "block order")
            for accession, start, size, digest, raw_size in block["rows"]:
                stream.seek(offset + index_size + start)
                compressed = stream.read(size)
                require(
                    hashlib.sha256(compressed).hexdigest() == digest,
                    f"{accession} digest",
                )
                data = gzip.decompress(compressed)
                record = json.loads(data)
                require(
                    len(data) == raw_size and record["accession"] == accession,
                    f"{accession} bytes",
                )
                require(
                    (accession, record["entry_version"]) == identities[row],
                    "source edition",
                )
                for section in SECTIONS:
                    require(
                        fingerprint(record[section])
                        == expected[section].pop(accession, empty),
                        f"{accession}: {section}",
                    )
                    totals[section] += len(record[section])
                    covered[section] += bool(record[section])
                covered["function"] += any(
                    r["type"] == "function" and r.get("text")
                    for r in record["comments"]
                )
                row += 1
    require(
        row == len(identities) and all(not table for table in expected.values()),
        "missing entries",
    )
    print(f"{row} reviewed entries match, including nested fields and evidence codes.")
    print("Rows checked:", dict(sorted(totals.items())))
    print("Proteins represented per section:", dict(sorted(covered.items())))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition", type=Path)
    parser.add_argument("tables", type=Path)
    args = parser.parse_args()
    audit(args.edition, args.tables)
