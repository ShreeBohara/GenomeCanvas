from __future__ import annotations

import gzip
import io
import lzma
import tarfile
from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path

import numpy as np
import pytest

from forge.uniprot.crc64 import crc64

from . import archive
from .archive import gunzip, members, parse_member_name
from .inputs import read_snapshot, write_snapshot
from .mmcif import MONOMERS, SourceModel, parse_model

FIXTURES = Path(__file__).parent / "fixtures"


def fixture(acc: str, ext: str) -> Path:
    return FIXTURES / f"AF-{acc}-F1-model_v6.{ext}.gz"


@pytest.mark.parametrize(("acc", "count"), [("P62805", 103), ("P01308", 110)])
def test_pdb_agrees_residue_for_residue(acc: str, count: int) -> None:
    cif = fixture(acc, "cif")
    model = parse_model(gzip.decompress(cif.read_bytes()).decode(), parse_member_name(cif.name))
    pdb = gzip.decompress(fixture(acc, "pdb").read_bytes()).decode().splitlines()
    dbref = next(r for r in pdb if r.startswith("DBREF")).split()
    assert dbref[6] == model.accession
    assert (int(dbref[8]), int(dbref[9])) == (model.align_begin, model.align_end)
    sequence = "".join(
        MONOMERS[monomer] for r in pdb if r.startswith("SEQRES") for monomer in r[19:70].split()
    )
    assert sequence == model.sequence
    assert crc64(sequence) == model.sequence_crc64
    atoms = [r for r in pdb if r.startswith("ATOM  ") and r[12:16].strip() == "CA"]
    assert len(atoms) == count
    assert [int(r[22:26]) for r in atoms] == list(range(1, count + 1))
    coords = [[int(Decimal(r[p : p + 8]) * 1000) for p in (30, 38, 46)] for r in atoms]
    assert model.ca_milli.tolist() == coords
    scores = [int(Decimal(r[60:66]) * 100) for r in atoms]
    assert model.plddt_centi.tolist() == scores
    if acc == "P62805":
        assert model.global_plddt_centi == 8983
        assert set(model.secondary) == {"H", "C"}


@pytest.mark.parametrize(
    ("before", "after", "error"),
    [
        ("_entry.id AF-P62805-F1", "_entry.id AF-P01308-F1", "identity"),
        ("seq_db_align_begin           1", "seq_db_align_begin           2", "bounds"),
        ("global.metric_value 89.83", "global.metric_value 70.00", "mean"),
        ("A MET 1   2 49.16", "A MET 1   2 51.16", "inconsistent C-alpha|mean"),
        ("UNP 1   M", "UNP 2   M", "C-alpha"),
        ("HELX_RH_AL_P", "BAD_DSSP", "BAD_DSSP"),
    ],
)
def test_source_contradictions_fail(before: str, after: str, error: str) -> None:
    file = fixture("P62805", "cif")
    text = gzip.decompress(file.read_bytes()).decode()
    assert before in text
    with pytest.raises((ValueError, KeyError), match=error):
        parse_model(text.replace(before, after), parse_member_name(file.name))


def _archive(names: list[str], member_type: bytes = tarfile.REGTYPE) -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as out:
        for name in names:
            info = tarfile.TarInfo(name)
            info.type = member_type
            data = gzip.compress(b"some bytes")
            info.size = len(data)
            out.addfile(info, io.BytesIO(data))
    return buf.getvalue()


@pytest.mark.parametrize(
    ("name", "type_id", "error"),
    [
        ("../AF-P62805-F1-model_v6.cif.gz", tarfile.REGTYPE, "name"),
        ("AF-P62805-F1-model_v5.cif.gz", tarfile.REGTYPE, "name"),
        ("AF-P62805-F1-model_v6.cif.gz", tarfile.SYMTYPE, "type"),
        ("AF-P62805-F1-model_v6.cif.gz", tarfile.REGTYPE, "missing mmCIF or PDB"),
    ],
)
def test_unsafe_or_unpaired_archive_stops(name: str, type_id: bytes, error: str) -> None:
    with pytest.raises(ValueError, match=error):
        list(members(io.BytesIO(_archive([name], type_id))))


def test_duplicate_header_trailing_or_truncated_tar() -> None:
    c = fixture("P62805", "cif").name
    with pytest.raises(ValueError, match="duplicate"):
        list(members(io.BytesIO(_archive([c, c]))))
    paired = _archive([c, fixture("P62805", "pdb").name])
    assert len(list(members(io.BytesIO(paired)))) == 2
    for damaged in (paired[:700], paired[:2560], paired + b"extra"):
        with pytest.raises(ValueError, match=r"truncated|ending"):
            list(members(io.BytesIO(damaged)))


def test_gzip_checks_bound_truncation_and_extra(monkeypatch: pytest.MonkeyPatch) -> None:
    data = gzip.compress(b"a" * 50)
    for damaged in (data[:-1], data + data):
        with pytest.raises(ValueError, match="gzip"):
            gunzip(damaged)
    monkeypatch.setattr(archive, "MAX_TEXT", 10)
    with pytest.raises(ValueError, match="overlarge"):
        gunzip(data)


def test_snapshot_exact_roundtrip_and_atomic_failure(tmp_path: Path) -> None:
    file = fixture("P01308", "cif")
    original = parse_model(
        gzip.decompress(file.read_bytes()).decode(), parse_member_name(file.name)
    )
    out = tmp_path / "sample.xz"
    write_snapshot(out, [original])
    (read,) = read_snapshot(out)
    for prop in (
        "accession",
        "fragment",
        "sequence",
        "sequence_crc64",
        "sequence_version_date",
        "align_begin",
        "align_end",
        "global_plddt_centi",
        "secondary",
    ):
        assert getattr(read, prop) == getattr(original, prop)
    np.testing.assert_array_equal(read.ca_milli, original.ca_milli)
    np.testing.assert_array_equal(read.plddt_centi, original.plddt_centi)
    saved = out.read_bytes()

    def broken() -> Iterator[SourceModel]:
        yield original
        raise ValueError("source failed")

    with pytest.raises(ValueError, match="source failed"):
        write_snapshot(out, broken())
    assert out.read_bytes() == saved
    content = lzma.decompress(saved)
    for damaged in (
        content[:-1],
        content + b"extra",
        content[:3],
        content[:8] + b"\xff" + content[9:],
    ):
        out.write_bytes(lzma.compress(damaged))
        with pytest.raises(ValueError, match=r"truncated|trailing|header"):
            list(read_snapshot(out))


def test_source_checksum_and_fragment_identity_are_verified(tmp_path: Path) -> None:
    from dataclasses import replace

    file = fixture("P62805", "cif")
    model = parse_model(gzip.decompress(file.read_bytes()).decode(), parse_member_name(file.name))
    out = tmp_path / "wrong.xz"
    for broken, error in (
        (replace(model, fragment=2), "fragment window"),
        (replace(model, sequence_crc64="A" * 16), "checksum"),
    ):
        write_snapshot(out, [broken])
        with pytest.raises(ValueError, match=error):
            list(read_snapshot(out))
