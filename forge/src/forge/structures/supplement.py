"""Rebuild both supplemental snapshots from the individually pinned v6 files."""

from __future__ import annotations

import argparse
import csv
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Final

from forge.pipeline.derived import read_derived
from forge.pipeline.fetch import fetch_pinned
from forge.pipeline.lock import FORGE_ROOT, PROFILES, Variant, verify_file
from forge.uniprot.crc64 import crc64

from .archive import parse_member_name
from .inputs import SourceModel, write_snapshot
from .mmcif import parse_model

MODEL_FOLDER: Final = "https://alphafold.ebi.ac.uk/files/"


def read_whole_model(path: Path, accession: str) -> SourceModel:
    """The one model of a protein short enough for AlphaFold DB to predict in one piece."""
    name = parse_member_name(f"AF-{accession}-F1-model_v6.cif.gz")
    model = parse_model(path.read_text(encoding="ascii"), name)
    if model.align_begin != 1 or crc64(model.sequence) != model.sequence_crc64:
        raise ValueError(f"{accession} does not contain the whole source sequence")
    return model


def _read_models(raw: object, cache: Path, local: Path | None) -> list[SourceModel]:
    if not isinstance(raw, dict):
        raise ValueError("supplement is missing its individual model pins")
    models = []
    for accession, pin in sorted(raw.items()):
        filename = f"AF-{accession}-F1-model_v6.cif"
        url = MODEL_FOLDER + filename
        if not isinstance(pin, dict) or pin.get("url") != url:
            raise ValueError(f"incorrect model pin for {accession}")
        variant = Variant(pin["bytes"], pin["sha256"], url, None, None, None)
        path = local / filename if local is not None else fetch_pinned(variant, cache, accession)
        verify_file(path, variant, filename)
        models.append(read_whole_model(path, accession))
    return models


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path("../build/forge-cache/downloads"))
    parser.add_argument(
        "--local", type=Path, help="directory containing the original named CIF files"
    )
    parser.add_argument("--output", type=Path, default=FORGE_ROOT / "derived")
    args = parser.parse_args()
    artifact = read_derived().artifact("alphafold_v6_supplement")
    models = _read_models(artifact.provenance["individual_models"], args.cache, args.local)
    with (FORGE_ROOT / "snapshots/sample-accessions.tsv").open() as stream:
        sample = {row["accession"] for row in csv.DictReader(stream, delimiter="\t")}
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.output) as tmp:
        for profile in PROFILES:
            pin = artifact.variant(profile)
            generated = Path(tmp) / Path(pin.path).name
            count = write_snapshot(
                generated,
                (m for m in models if profile == "full" or m.accession in sample),
                selected_accessions=None if profile == "full" else sample,
            )
            verify_file(
                generated, Variant(pin.bytes, pin.sha256, None, pin.path, None, None), pin.path
            )
            generated.replace(args.output / generated.name)
            print(f"{profile}: {count} models, {pin.bytes} bytes, SHA-256 {pin.sha256}")


if __name__ == "__main__":
    main()
