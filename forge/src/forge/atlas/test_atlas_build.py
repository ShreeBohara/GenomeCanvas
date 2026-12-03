"""The sample atlas release: complete, consistent, byte-identical, and refusing a stale map."""

from __future__ import annotations

import gzip
import hashlib
import itertools
import json
import math
import shutil
import struct
from collections import Counter
from dataclasses import replace
from datetime import date
from pathlib import Path

import h5py
import numpy as np
import pytest

from forge.atlas.projection import DERIVED_ID as PROJECTION_ID
from forge.atlas.release import build_atlas_files
from forge.atlas.stage import MAP_ID
from forge.atlas.tables import PINNED_MAP
from forge.ledger import DEFAULT_LEDGER, parse_ledger, read_ledger
from forge.pipeline.arrow import Table, build_table, encode_parquet, read_parquet
from forge.pipeline.derived import DerivedLock, format_derived, read_derived
from forge.pipeline.lock import FORGE_ROOT, Lock, read_lock
from forge.pipeline.runner import BuildError, BuildResult, run_build
from forge.pipeline.stage import StageInputs
from forge.release_names import is_content_hashed, is_servable
from forge.stages import STAGES
from forge.structures.inputs import read_snapshot
from forge.structures.stage import ARCHIVE_ID, STRUCTURES_STAGE, SUPPLEMENT_ID

TODAY = date(2026, 12, 2)
LAYOUT_CHECK = "map_positions: the layout matches the vectors it was computed from"


def _build(cache: Path, lock: Lock | None = None, root: Path = FORGE_ROOT) -> BuildResult:
    return run_build(
        STAGES,
        lock=lock or read_lock(root / "downloads.lock.json"),
        ledger=parse_ledger(read_ledger(DEFAULT_LEDGER)),
        profile="sample",
        today=TODAY,
        cache_root=cache,
        fetch=None,
        forge_root=root,
    )


@pytest.fixture(scope="module")
def sample(tmp_path_factory: pytest.TempPathFactory) -> BuildResult:
    return _build(tmp_path_factory.mktemp("cache"))


@pytest.fixture(scope="module")
def atlas(sample: BuildResult) -> dict[str, bytes]:
    return build_atlas_files(sample)


def _file(atlas: dict[str, bytes], key: str) -> bytes:
    manifest = json.loads(atlas["manifest.json"])
    return atlas[manifest["files"][key]["path"]]


def test_two_builds_write_the_same_atlas(atlas: dict[str, bytes], tmp_path: Path) -> None:
    again = build_atlas_files(_build(tmp_path / "cache"))
    digest = {n: hashlib.sha256(d).hexdigest() for n, d in atlas.items()}
    assert digest == {n: hashlib.sha256(d).hexdigest() for n, d in again.items()}


def test_the_manifest_names_every_file_with_its_hash(atlas: dict[str, bytes]) -> None:
    manifest = json.loads(atlas["manifest.json"])
    assert manifest["format"] == "release/1"
    assert manifest["release"] == "atlas-sample"
    assert manifest["sample"] is True
    assert manifest["sample_notice"]
    assert manifest["row_count"] == 200
    assert len(manifest["categories"]) == 10
    for entry in manifest["files"].values():
        data = atlas[entry["path"]]
        assert len(data) == entry["bytes"]
        assert hashlib.sha256(data).hexdigest() == entry["sha256"]
    assert set(manifest["map"]["provenance"]) == {PROJECTION_ID, MAP_ID}
    summary = manifest["structures"]
    assert summary["kind"] == "predicted"
    assert summary["source"] == "alphafold-db"
    assert summary["source"] in manifest["sources"]
    structure_rows = json.loads(_file(atlas, "structure-0"))["rows"]
    assert summary["protein_counts"] == Counter(r["status"] for r in structure_rows)
    assert sum(summary["protein_counts"].values()) == manifest["row_count"]
    assert summary["model_count"] == sum(len(r["models"]) for r in structure_rows)
    assert manifest["map"]["kind"] == "predicted"
    assert manifest["map"]["layout"]["chosen"]
    assert manifest["map"]["function_transfer"]["aspects"]
    assert manifest["sources"]["uniprot"]["licence"] == "CC-BY-4.0"


def test_every_file_is_servable_and_every_data_file_is_hashed(atlas: dict[str, bytes]) -> None:
    # Moved here from the retired skeleton's test when step 2E removed it.
    assert "manifest.json" in atlas
    for name in atlas:
        assert is_servable(name), name
        assert is_content_hashed(name) is (name != "manifest.json"), name


def test_unplaced_rows_are_nan_in_the_points_and_absent_in_the_vectors(
    atlas: dict[str, bytes],
) -> None:
    manifest = json.loads(atlas["manifest.json"])
    n = manifest["row_count"]
    points = _file(atlas, "points")
    assert len(points) == 16 + 9 * n
    xs = struct.unpack_from(f"<{n}f", points, 16)
    unplaced = json.loads(_file(atlas, "unplaced"))["rows"]
    nan_rows = [i for i, x in enumerate(xs) if math.isnan(x)]
    assert nan_rows == [u["row"] for u in unplaced]
    assert n - len(nan_rows) == manifest["placed_count"]
    vectors = _file(atlas, "vectors")
    bits = vectors[16 : 16 + 28]
    present = [i for i in range(n) if bits[i >> 3] >> (i & 7) & 1]
    assert sorted(set(range(n)) - set(present)) == nan_rows
    index = json.loads(_file(atlas, "proteins"))["rows"]
    assert [r["accession"] for r in index] == sorted(r["accession"] for r in index)
    assert all(index[i]["group"] is None for i in nan_rows)


def test_titin_and_the_two_mucins_are_not_placed_because_of_their_length(
    atlas: dict[str, bytes],
) -> None:
    unplaced = {u["accession"]: u for u in json.loads(_file(atlas, "unplaced"))["rows"]}
    for accession in ("Q8WZ42", "Q8WXI7", "Q9H195"):
        assert unplaced[accession]["reason_code"] == "longer_than_12000"


def _scratch_root(tmp_path: Path) -> Path:
    root = tmp_path / "forge"
    shutil.copytree(FORGE_ROOT / "snapshots", root / "snapshots")
    shutil.copytree(FORGE_ROOT / "derived", root / "derived")
    shutil.copy(FORGE_ROOT / "derived.lock.json", root / "derived.lock.json")
    shutil.copy(FORGE_ROOT / "downloads.lock.json", root / "downloads.lock.json")
    return root


def test_a_layout_computed_from_other_vectors_is_refused(tmp_path: Path) -> None:
    """One protein's embedding changes upstream (re-pinned); its pinned position is refused."""
    root = _scratch_root(tmp_path)
    lock = read_lock(root / "downloads.lock.json")
    artifact = lock.artifact("uniprot_human_embeddings")
    path = root / str(artifact.variant("sample").path)
    with h5py.File(path, "r+") as handle:
        first = sorted(handle.keys())[0]
        values = np.array(handle[first][()], dtype="<f2")
        values[0] = values[0] + np.float16(0.5)
        handle[first][...] = values
    data = path.read_bytes()
    pinned = replace(
        artifact.variant("sample"), bytes=len(data), sha256=hashlib.sha256(data).hexdigest()
    )
    lock = Lock(
        {
            **lock.artifacts,
            artifact.id: replace(artifact, variants={**artifact.variants, "sample": pinned}),
        }
    )
    result = _build(tmp_path / "cache", lock=lock, root=root)
    failed = {c.name: c for c in result.failed_errors}
    assert LAYOUT_CHECK in failed
    assert failed[LAYOUT_CHECK].examples == (first,)


def test_a_pinned_row_for_another_vector_is_refused(tmp_path: Path) -> None:
    """The pinned layout itself says a row came from a different vector."""
    root = _scratch_root(tmp_path)
    derived = read_derived(root / "derived.lock.json")
    entry = derived.artifact(MAP_ID)
    path = root / entry.variant("sample").path
    table = read_parquet(path, PINNED_MAP)
    columns = {n: table.column(n) for n in PINNED_MAP.column_names}
    columns["vector_sha256"][0] = "0" * 64
    data = encode_parquet(build_table(PINNED_MAP, columns))
    path.write_bytes(data)
    variant = replace(
        entry.variant("sample"), bytes=len(data), sha256=hashlib.sha256(data).hexdigest()
    )
    (root / "derived.lock.json").write_text(
        format_derived(
            DerivedLock(
                {
                    **derived.artifacts,
                    MAP_ID: replace(entry, variants={**entry.variants, "sample": variant}),
                }
            )
        )
    )
    result = _build(tmp_path / "cache", root=root)
    assert LAYOUT_CHECK in [c.name for c in result.failed_errors]


def test_a_layout_pinned_to_other_downloads_stops_the_build(tmp_path: Path) -> None:
    root = _scratch_root(tmp_path)
    derived = read_derived(root / "derived.lock.json")
    entry = derived.artifact(MAP_ID)
    stale = replace(entry, inputs={**entry.inputs, "uniprot_human_embeddings": "f" * 64})
    (root / "derived.lock.json").write_text(
        format_derived(DerivedLock({**derived.artifacts, MAP_ID: stale}))
    )
    with pytest.raises(BuildError, match="compute it again"):
        _build(tmp_path / "cache", root=root)


def test_every_sample_range_matches_the_original_positions_and_scores(
    sample: BuildResult, atlas: dict[str, bytes]
) -> None:
    source = FORGE_ROOT / str(sample.artifacts[ARCHIVE_ID][1].path)
    supplement = FORGE_ROOT / sample.derived[SUPPLEMENT_ID].variant("sample").path
    rows = json.loads(_file(atlas, "structure-0"))["rows"]
    pieces = {
        (row["accession"], piece["fragment"]): piece for row in rows for piece in row["models"]
    }
    data = _file(atlas, "backbones")
    decoded_bytes = 0
    for model in itertools.chain(read_snapshot(source), read_snapshot(supplement)):
        piece = pieces.pop((model.accession, model.fragment))
        size = len(model.sequence)
        assert piece["bytes"] == 14 * size
        assert piece["start"] == model.align_begin
        assert piece["end"] == model.align_end
        offset = piece["offset"]
        coords = np.ndarray((size, 3), dtype="<i4", buffer=data, offset=offset, strides=(14, 4))
        scores = np.ndarray((size,), dtype="<u2", buffer=data, offset=offset + 12, strides=(14,))
        np.testing.assert_array_equal(coords, model.ca_milli)
        np.testing.assert_array_equal(scores, model.plddt_centi)
        assert piece["secondary_counts"] == [model.secondary.count(c) for c in "HEC"]
        decoded_bytes += size * 14
    assert decoded_bytes == len(data)
    assert not pieces


def test_sample_snapshot_refuses_a_different_protein_selection(sample: BuildResult) -> None:
    sequences = sample.tables["sequences"]
    inputs = StageInputs(
        profile="sample",
        artifacts={ARCHIVE_ID: FORGE_ROOT / str(sample.artifacts[ARCHIVE_ID][1].path)},
        variants={},
        params={},
        tables={
            "sequences": Table(sequences.raw.slice(1), sequences.schema),
            "cross_references": sample.tables["cross_references"],
        },
        derived_paths={
            SUPPLEMENT_ID: FORGE_ROOT / sample.derived[SUPPLEMENT_ID].variant("sample").path
        },
    )
    with pytest.raises(ValueError, match=r"selection|accession"):
        STRUCTURES_STAGE.run(inputs)


def test_curated_ranges_reproduce_the_pinned_rows(
    atlas: dict[str, bytes], sample: BuildResult
) -> None:
    directory = json.loads(_file(atlas, "curated"))
    assert directory["format"] == "curated-directory/1"
    assert directory["evidence"] == {
        r["code"]: r["label"] for r in sample.tables["evidence_codes"].raw.to_pylist()
    }
    records = {}
    for block, (pack_id, offset, size, digest) in enumerate(directory["blocks"]):
        pack = _file(atlas, f"annotations-{pack_id}")
        header = pack[offset : offset + size]
        assert hashlib.sha256(header).hexdigest() == digest
        index = json.loads(header)
        assert index["first_row"] == 256 * block
        for accession, start, length, record_digest, raw_size in index["rows"]:
            raw = pack[offset + size + start : offset + size + start + length]
            assert hashlib.sha256(raw).hexdigest() == record_digest
            inflated = gzip.decompress(raw)
            assert len(inflated) == raw_size
            record = json.loads(inflated)
            assert record["accession"] == accession
            records[accession] = record
    assert {a: r["entry_version"] for a, r in records.items()} == {
        r["accession"]: r["entry_version"] for r in sample.tables["proteins"].raw.to_pylist()
    }
    for table in ("comments", "subcellular_locations", "diseases", "keywords", "features"):
        expected = [
            {k: v for k, v in row.items() if v is not None and k != "evidence_kind"}
            for row in sample.tables[table].raw.to_pylist()
            if table != "comments" or row["type"] in ("function", "subcellular location", "disease")
        ]
        actual = [{"accession": a, **r} for a, rec in records.items() for r in rec[table]]
        assert actual == expected
