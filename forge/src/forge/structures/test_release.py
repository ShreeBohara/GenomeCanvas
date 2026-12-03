from __future__ import annotations

import hashlib
import json
import struct
from dataclasses import replace
from pathlib import Path

import numpy as np
import pytest

from forge.atlas.release import write_atlas
from forge.pipeline.arrow import build_table
from forge.pipeline.lock import FORGE_ROOT
from forge.pipeline.stage import CheckContext
from forge.structures.compare import assemble_sequence, differences
from forge.structures.inputs import SourceModel
from forge.structures.records import measure, pack
from forge.structures.release import structure_files
from forge.structures.stage import STRUCTURES_STAGE, join
from forge.structures.tables import BACKBONES, COVERAGE, MODELS, RESIDUES
from forge.uniprot.crc64 import crc64


def model(sequence: str = "MACDEF", *, accession: str = "P00001") -> SourceModel:
    n = len(sequence)
    xyz = np.zeros((n, 3), dtype=np.int32)
    xyz[:, 0] = np.arange(n) * 3800
    return SourceModel(
        accession,
        1,
        1,
        n,
        sequence,
        crc64(sequence),
        "2020-03-01",
        8050,
        xyz,
        np.full(n, 8050, dtype=np.int32),
        "C" * n,
    )


def test_worked_vector_matches_signed_little_endian_rows() -> None:
    vector = json.loads(
        (FORGE_ROOT.parent / "packages/protocol/vectors/backbones-1.json").read_bytes()
    )
    rows = np.array(vector["rows"], dtype=np.int32)
    record = pack(rows[:, :3], rows[:, 3])
    assert record.hex() == vector["hex"]
    assert hashlib.sha256(record).hexdigest() == vector["sha256"]
    assert list(struct.iter_unpack("<iiiH", record)) == list(map(tuple, vector["rows"]))


@pytest.mark.parametrize(
    ("current", "kind", "source_offset", "old", "new"),
    [
        ("MACDEFG", "insertion", 6, "", "G"),
        ("MACDE", "deletion", 5, "F", ""),
        ("MACWDEF", "insertion", 3, "", "W"),
        ("MADEF", "deletion", 2, "C", ""),
        ("MACDNF", "substitution", 4, "E", "N"),
    ],
)
def test_stored_model_explains_exact_sequence_difference(
    current: str, kind: str, source_offset: int, old: str, new: str
) -> None:
    result = join({"P00001": current}, set(), [model()], [])
    coverage = result.tables[COVERAGE.name].raw.to_pylist()[0]
    piece = result.tables[MODELS.name].raw.to_pylist()[0]
    assert coverage["whole_sequence_match"] is False
    assert coverage["source_length"] == 6
    assert coverage["current_length"] == piece["current_end"] == len(current)
    assert piece["sequence_match"] is False
    assert "older" in piece["sequence_note"]
    assert json.loads(coverage["differences"]) == [
        {
            "type": kind,
            "source_offset": source_offset,
            "source": old,
            "current_offset": source_offset,
            "current": new,
        }
    ]
    assert coverage["differences"] == piece["differences"]


def test_missing_archive_link_and_pinned_supplement_are_distinguished() -> None:
    source = model()
    ids = ["P00001", "P00002", "P00003"]
    result = join(dict.fromkeys(ids, source.sequence), set(ids[:2]), [], [source])
    cover = result.tables[COVERAGE.name].raw.to_pylist()
    assert [c["reason_code"] for c in cover] == [
        None,
        "linked_model_unavailable",
        "no_model_or_link",
    ]
    assert result.report["linked_missing_from_archive"] == 2
    assert result.tables[MODELS.name].column("origin") == ["supplement"]
    assert cover[1]["source_length"] is None


def test_fragment_overlap_preserves_independent_frames_and_source_crc() -> None:
    letters = "A" * 1400 + "CD"
    first = replace(model(letters[:1400]), sequence_crc64=crc64(letters))
    second = replace(
        model(letters[200:]),
        fragment=2,
        align_begin=201,
        align_end=1402,
        sequence_crc64=crc64(letters),
    )
    second.ca_milli[:, 1] = 7200
    result = join({first.accession: letters + "E"}, set(), [second, first], [])
    rows = result.tables[MODELS.name].raw.to_pylist()
    assert all(r["sequence_match"] for r in rows)
    assert "differs elsewhere" in rows[1]["sequence_note"]
    assert result.tables[COVERAGE.name].column("whole_sequence_match") == [False]
    data = {key: blob for key, blob, _, _ in structure_files(result.tables, [first.accession])}
    pieces = json.loads(data["structure-0"])["rows"][0]["models"]
    for m, p in zip((first, second), pieces, strict=True):
        record = data["backbones"][p["offset"] : p["offset"] + p["bytes"]]
        assert [r[:3] for r in struct.iter_unpack("<iiiH", record)] == list(map(tuple, m.ca_milli))
        assert [r[3] for r in struct.iter_unpack("<iiiH", record)] == m.plddt_centi.tolist()
    with pytest.raises(ValueError, match="overlap"):
        assemble_sequence([first, replace(second, sequence="W" + second.sequence[1:])])
    with pytest.raises(ValueError, match="CRC64"):
        assemble_sequence([first])
    with pytest.raises(ValueError, match="identity"):
        assemble_sequence([first, replace(second, accession="P00002")])
    with pytest.raises(ValueError, match="identity"):
        assemble_sequence([first, first])
    with pytest.raises(ValueError, match="coverage"):
        assemble_sequence([first, replace(second, align_begin=202, align_end=1403)])


def test_counts_at_band_boundaries_radius_and_geometry() -> None:
    piece = model("ACDEFG")
    scores = np.array([9001, 9000, 7000, 6999, 5000, 4999], dtype=np.int32)
    piece.ca_milli[-1, 0] += 1200
    stats, _ = measure(
        replace(piece, plddt_centi=scores, global_plddt_centi=7000, secondary="HHECCC")
    )
    assert stats["confidence_counts"] == [1, 2, 2, 1]
    assert stats["secondary_counts"] == [2, 1, 3]
    assert stats["unusual_steps"] == [5]
    assert stats["shortest_step_squared"] == 3800**2
    assert stats["longest_step_squared"] == 5000**2
    assert stats["radius_of_gyration_milli"] == round(float(np.std(piece.ca_milli[:, 0])))
    with pytest.raises(ValueError, match="confidence"):
        measure(replace(piece, global_plddt_centi=400))
    with pytest.raises(ValueError, match="per-residue"):
        measure(replace(piece, ca_milli=piece.ca_milli[:-1]))
    with pytest.raises(ValueError, match="every consecutive"):
        measure(replace(piece, ca_milli=piece.ca_milli * 10))
    with pytest.raises(ValueError, match="coincide"):
        measure(replace(piece, ca_milli=np.zeros_like(piece.ca_milli)))


def test_same_length_corruption_of_packed_positions_fails_writer_and_check() -> None:
    piece = model()
    output = join({piece.accession: piece.sequence}, set(), [piece], [])
    original = output.tables[BACKBONES.name]
    record = original.raw["record"][0].as_py()
    corrupt = build_table(
        BACKBONES,
        {
            "accession": [piece.accession],
            "fragment": [1],
            "record": [bytes([record[0] ^ 16]) + record[1:]],
        },
    )
    tables = {**output.tables, BACKBONES.name: corrupt}
    with pytest.raises(ValueError, match="corrupt backbone"):
        list(structure_files(tables, [piece.accession]))
    check = STRUCTURES_STAGE.checks[1]
    assert check.run(CheckContext(output.tables, {})).passed
    assert not check.run(CheckContext(tables, {})).passed
    residues = build_table(
        RESIDUES,
        {
            "accession": [piece.accession],
            "fragment": [1],
            "start": [1],
            "plddt_centi": [[9000] * 6],
            "secondary": ["C" * 6],
        },
    )
    assert not check.run(CheckContext({**output.tables, RESIDUES.name: residues}, {})).passed


def test_blocks_follow_atlas_rows_and_clean_obsolete_objects(tmp_path: Path) -> None:
    ids = [f"P{i:05d}" for i in range(257)]
    piece = model(accession=ids[-1])
    result = join(dict.fromkeys(ids, "MACDEF"), set(), [piece], [])
    files = {key: data for key, data, _, _ in structure_files(result.tables, ids)}
    block = json.loads(files["structure-1"])
    assert block["first_row"] == 256
    assert block["rows"][0]["accession"] == ids[-1]
    assert block["rows"][0]["models"][0]["offset"] == 0
    assert len(json.loads(files["structure-0"])["rows"]) == 256
    with pytest.raises(ValueError, match="row order"):
        list(structure_files(result.tables, list(reversed(ids))))
    stale = tmp_path / "structure-9.0123456789abcdef.json"
    stale.write_bytes(b"obsolete")
    retained = tmp_path / "local-notes.txt"
    retained.write_bytes(b"keep")
    write_atlas({"manifest.json": b"{}"}, tmp_path)
    assert not stale.exists()
    assert retained.exists()


def test_edits_have_absolute_offsets_for_truncated_fragment() -> None:
    assert json.loads(differences("AA", "", 120, 100)) == [
        {
            "type": "deletion",
            "source_offset": 120,
            "current_offset": 100,
            "source": "AA",
            "current": "",
        }
    ]
