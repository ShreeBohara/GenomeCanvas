"""Typed source streams for v6 human predictions and their offline subsets."""

from __future__ import annotations

import hashlib
import lzma
import re
import struct
from collections.abc import Iterable, Iterator
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from forge.pipeline.lock import read_lock, verify_file
from forge.uniprot.crc64 import crc64

from .archive import gunzip, members
from .mmcif import SourceModel as SourceModel
from .mmcif import parse_model

MAGIC = b"GCAFDB6\x01"
SAMPLE_MAGIC = b"GCAFDB6\x02"
# accession length, piece, first residue, count, global confidence
HEADER = struct.Struct("<BHIHH")
END = b"\x00"


def _archive_models(path: Path, accessions: set[str] | None) -> Iterator[SourceModel]:
    verify_file(
        path, read_lock().artifact("alphafold_human_structures").variant("full"), "AlphaFold DB v6"
    )
    with path.open("rb") as stream:
        for name, compressed in members(stream):
            if accessions is not None and name.accession not in accessions:
                continue
            data = gunzip(compressed)
            if name.format == "cif":
                yield parse_model(data.decode("ascii"), name)


def _verified_sequences(models: Iterable[SourceModel]) -> Iterator[SourceModel]:
    # A fragment's CRC identifies the entire reference sequence. Retain only
    # sequence windows until we can compare all overlapping pieces in order.
    windows: dict[str, dict[int, tuple[int, str]]] = {}
    identities: dict[str, tuple[str, str]] = {}
    for model in models:
        acc = model.accession
        identity = (model.sequence_crc64, model.sequence_version_date)
        pieces = windows.setdefault(acc, {})
        if identities.setdefault(acc, identity) != identity or model.fragment in pieces:
            raise ValueError(f"{acc}: conflicting source identity or duplicate piece")
        pieces[model.fragment] = (model.align_begin, model.sequence)
        yield model
    for acc, pieces in windows.items():
        sequence = ""
        for expected, (number, (first, piece)) in enumerate(sorted(pieces.items()), 1):
            overlap = len(sequence) - first + 1
            if (
                number != expected
                or first != 1 + 200 * (number - 1)
                or not 0 <= overlap < len(piece)
                or sequence[first - 1 :] != piece[:overlap]
                or (number < len(pieces) and len(piece) != 1400)
            ):
                raise ValueError(f"{acc}: missing or inconsistent fragment window {number}")
            sequence += piece[overlap:]
        if crc64(sequence) != identities[acc][0]:
            raise ValueError(f"{acc}: sequence checksum does not match the model source")


def read_archive(path: Path, accessions: set[str] | None = None) -> Iterator[SourceModel]:
    yield from _verified_sequences(_archive_models(path, accessions))


def _record(model: SourceModel) -> bytes:
    n = len(model.sequence)
    accession = model.accession.encode("ascii")
    return b"".join(
        [
            HEADER.pack(
                len(accession), model.fragment, model.align_begin, n, model.global_plddt_centi
            ),
            accession,
            bytes.fromhex(model.sequence_crc64),
            model.sequence_version_date.encode("ascii"),
            model.sequence.encode("ascii"),
            model.secondary.encode("ascii"),
            model.ca_milli.T.astype("<i4").tobytes(),
            model.plddt_centi.astype("<u2").tobytes(),
        ]
    )


def _selection_digest(accessions: set[str]) -> bytes:
    return hashlib.sha256(("\n".join(sorted(accessions)) + "\n").encode("ascii")).digest()


def write_snapshot(
    path: Path,
    models: Iterable[SourceModel],
    *,
    preset: int = 6,
    selected_accessions: set[str] | None = None,
) -> int:
    count = 0
    with TemporaryDirectory(dir=path.parent) as temporary:
        partial = Path(temporary) / "snapshot.xz"
        with lzma.open(partial, "wb", preset=preset) as stream:
            if selected_accessions is None:
                stream.write(MAGIC)
            else:
                stream.write(SAMPLE_MAGIC + _selection_digest(selected_accessions))
            for model in models:
                if selected_accessions is not None and model.accession not in selected_accessions:
                    raise ValueError(f"{model.accession} is outside the sample selection")
                stream.write(_record(model))
                count += 1
            stream.write(END)
        # The completed file is the only state that may replace an older snapshot.
        partial.replace(path)
    return count


def _exact(stream: lzma.LZMAFile, size: int) -> bytes:
    data = stream.read(size)
    if len(data) != size:
        raise ValueError("truncated AlphaFold snapshot")
    return data


def _read_header(stream: lzma.LZMAFile, expected_accessions: set[str] | None) -> None:
    magic = _exact(stream, len(MAGIC))
    if magic == SAMPLE_MAGIC:
        digest = _exact(stream, 32)
        if expected_accessions is not None and digest != _selection_digest(expected_accessions):
            raise ValueError("structure snapshot was cut for a different sample selection")
    elif magic != MAGIC:
        raise ValueError("unknown AlphaFold snapshot format")
    elif expected_accessions is not None:
        raise ValueError("structure snapshot lacks the sample selection digest")


def verify_selection(path: Path, accessions: set[str]) -> None:
    with lzma.open(path, "rb") as stream:
        _read_header(stream, accessions)


def _snapshot_models(path: Path, expected_accessions: set[str] | None) -> Iterator[SourceModel]:
    with lzma.open(path, "rb") as stream:
        _read_header(stream, expected_accessions)
        while (prefix := _exact(stream, 1)) != END:
            k, fragment, start, n, mean = HEADER.unpack(prefix + _exact(stream, HEADER.size - 1))
            if not 6 <= k <= 10 or not fragment or not start or not 0 < n <= 2700 or mean > 10000:
                raise ValueError("invalid AlphaFold record header")
            acc = _exact(stream, k).decode("ascii")
            crc = _exact(stream, 8).hex().upper()
            version = _exact(stream, 10).decode("ascii")
            seq = _exact(stream, n).decode("ascii")
            ss = _exact(stream, n).decode("ascii")
            xyz = (
                np.frombuffer(_exact(stream, 12 * n), dtype="<i4").reshape(3, n).T.astype(np.int32)
            )
            conf = np.frombuffer(_exact(stream, 2 * n), dtype="<u2").astype(np.int32)
            if (
                (expected_accessions is not None and acc not in expected_accessions)
                or not re.fullmatch("[A-Z0-9]{6,10}", acc)
                or not re.fullmatch("[A-Z]+", seq)
                or not set(ss) <= {"H", "E", "C"}
                or date.fromisoformat(version).isoformat() != version
                or int(conf.max()) > 10000
                or abs(int(conf.sum()) - mean * n) > n
            ):
                raise ValueError("invalid AlphaFold snapshot record")
            yield SourceModel(
                acc, fragment, start, start + n - 1, seq, crc, version, mean, xyz, conf, ss
            )
        if stream.read(1):
            raise ValueError("trailing AlphaFold snapshot records")


def read_snapshot(
    path: Path, *, expected_accessions: set[str] | None = None
) -> Iterator[SourceModel]:
    yield from _verified_sequences(_snapshot_models(path, expected_accessions))
