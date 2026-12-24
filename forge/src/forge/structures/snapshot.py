"""Regenerate a lossless sample directly from the authenticated v6 archive."""

import argparse
import csv
from pathlib import Path

from forge.pipeline.lock import FORGE_ROOT

from .inputs import read_archive, write_snapshot


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument(
        "--all", action="store_true", help="include all archive entries for local analysis"
    )
    args = parser.parse_args()
    if args.all and args.output is None:
        parser.error("--all needs a separate output path")
    output = args.output or FORGE_ROOT / "snapshots/alphafold_v6.sample.bin.xz"
    with (FORGE_ROOT / "snapshots/sample-accessions.tsv").open() as rows:
        selected = {row["accession"] for row in csv.DictReader(rows, delimiter="\t")}
    count = write_snapshot(
        output,
        read_archive(args.archive, None if args.all else selected),
        preset=1 if args.all else 6,
        selected_accessions=None if args.all else selected,
    )
    print(f"{count} models, {output.stat().st_size} bytes")


if __name__ == "__main__":
    main()
