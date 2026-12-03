"""Check the released mmCIF-derived coordinates against their independent PDB records."""

import argparse
import gzip
import hashlib
import json
import re
import struct
import tarfile
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PDB_NAME = re.compile(r"AF-([A-Z0-9]+)-F([1-9][0-9]*)-model_v6\.pdb\.gz")
CA = re.compile(rb"^(?:ATOM  |HETATM).{6} CA .+$", re.MULTILINE)


@dataclass(frozen=True)
class Range:
    start: int
    end: int
    offset: int
    size: int
    sha256: str


def sha_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def compare(archive: Path, atlas: Path) -> None:
    locked = json.loads((ROOT / "forge/downloads.lock.json").read_bytes())
    pin = locked["artifacts"]["alphafold_human_structures"]["full"]
    if archive.stat().st_size != pin["bytes"] or sha_file(archive) != pin["sha256"]:
        raise ValueError(
            "The local archive differs from the pinned AlphaFold DB v6 source"
        )
    files = json.loads((atlas / "manifest.json").read_bytes())["files"]
    pack = files["backbones"]
    if sha_file(atlas / pack["path"]) != pack["sha256"]:
        raise ValueError("Backbone pack differs from its manifest")
    reviewed: set[str] = set()
    expected: dict[tuple[str, int], Range] = {}
    for key, descriptor in files.items():
        if not key.startswith("structure-"):
            continue
        block = (atlas / descriptor["path"]).read_bytes()
        if hashlib.sha256(block).hexdigest() != descriptor["sha256"]:
            raise ValueError(f"{key} differs from its manifest")
        for row in json.loads(block)["rows"]:
            accession = row["accession"]
            if accession in reviewed:
                raise ValueError(f"Duplicate protein {accession}")
            reviewed.add(accession)
            for model in row["models"]:
                if model["origin"] == "archive":
                    identity = (accession, model["fragment"])
                    if identity in expected:
                        raise ValueError(f"Repeated archived model {identity}")
                    expected[identity] = Range(
                        model["start"],
                        model["end"],
                        model["offset"],
                        model["bytes"],
                        model["sha256"],
                    )
    if not expected:
        raise ValueError("No archived model ranges to check")
    model_count = len(expected)
    residues = 0
    with (
        tarfile.open(archive, "r:") as tar,
        (atlas / pack["path"]).open("rb") as binary,
    ):
        for member in tar:
            match = PDB_NAME.fullmatch(member.name)
            if match is None or match[1] not in reviewed:
                continue
            accession = match[1]
            record = expected.pop((accession, int(match[2])), None)
            body = tar.extractfile(member)
            if record is None or body is None:
                raise ValueError(f"{member.name} has no unique released range")
            with body:
                pdb = gzip.decompress(body.read())
            ref = re.search(rb"^DBREF .+$", pdb, re.MULTILINE)
            fields = ref[0].split() if ref else []
            if (
                len(fields) < 10
                or fields[6].decode() != accession
                or [int(v) for v in fields[-2:]] != [record.start, record.end]
            ):
                raise ValueError(
                    f"{member.name} disagrees with the released identity or window"
                )
            source_bytes = bytearray()
            for i, atom in enumerate(CA.finditer(pdb), 1):
                line = atom[0]
                if int(line[22:26]) != i:
                    raise ValueError(
                        f"{member.name} has an unexpected C-alpha residue index"
                    )
                # PDB 8.3 coordinate fields and 6.2 B-factors are already fixed-point.
                xyz = [int(line[j : j + 8].replace(b".", b"")) for j in (30, 38, 46)]
                score = int(line[60:66].replace(b".", b""))
                source_bytes.extend(struct.pack("<iiiH", *xyz, score))
            binary.seek(record.offset)
            if (
                len(source_bytes) != 14 * (record.end - record.start + 1)
                or len(source_bytes) != record.size
                or hashlib.sha256(source_bytes).hexdigest() != record.sha256
                or binary.read(record.size) != source_bytes
            ):
                raise ValueError(
                    f"{member.name} disagrees with its released coordinates or scores"
                )
            residues += len(source_bytes) // 14
    if expected:
        raise ValueError(
            f"{len(expected)} released archive ranges have no corresponding PDB"
        )
    print(
        f"Verified {model_count:,} archived model ranges and {residues:,} residue observations"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="the pinned human v6 tar")
    parser.add_argument("atlas", type=Path, help="the built atlas release folder")
    args = parser.parse_args()
    compare(args.archive, args.atlas)
