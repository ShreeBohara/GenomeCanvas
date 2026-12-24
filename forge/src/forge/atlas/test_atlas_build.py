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

from forge.atlas.names import is_broad, name_key, shown_text
from forge.atlas.places import name_places
from forge.atlas.projection import DERIVED_ID as PROJECTION_ID
from forge.atlas.release import build_atlas_files
from forge.atlas.stage import GROUPS_STAGE, MAP_ID
from forge.atlas.tables import GROUP_TERMS, GROUPS, MAP_POSITIONS, PINNED_MAP
from forge.atlas.terms import Term
from forge.ledger import DEFAULT_LEDGER, parse_ledger, read_ledger
from forge.pipeline.arrow import Table, build_table, encode_parquet, read_parquet
from forge.pipeline.derived import DerivedLock, format_derived, read_derived
from forge.pipeline.lock import FORGE_ROOT, Lock, read_lock
from forge.pipeline.runner import BuildError, BuildResult, run_build
from forge.pipeline.stage import CheckContext, StageInputs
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


def _group_name_problems(document: dict[str, object]) -> list[str]:
    """Read a groups/2 document as an outsider would: by its own rule block only."""
    rule = document["rule"]
    assert isinstance(rule, dict)
    broad = {row["term_id"] for row in rule["broad_terms"]}
    rewordings = {row["term_id"]: row for row in rule["rewordings"]}
    groups = document["groups"]
    assert isinstance(groups, list)
    problems: list[str] = []
    seen: dict[str, int] = {}
    for group in groups:
        name, label = group["name"], group["label"]
        if name is None:
            if label is not None:
                problems.append(f"group {group['group']}: a label without a name")
            continue
        text, term = name["text"], name["term"]
        key = " ".join(text.casefold().replace("-", " ").split())
        if key in seen:
            problems.append(f"groups {seen[key]} and {group['group']} both show {text!r}")
        seen[key] = group["group"]
        if label != text:
            problems.append(f"group {group['group']}: label {label!r} is not {text!r}")
        if name["term_id"] in broad:
            problems.append(f"group {group['group']}: {text!r} is a broad term")
        if name["count"] < rule["coverage_min"] * group["size"]:
            problems.append(f"group {group['group']}: {text!r} is carried by too few members")
        expected = {
            "verbatim": term,
            "capitalised": term[:1].upper() + term[1:],
            "reworded": rewordings.get(name["term_id"], {}).get("wording"),
        }.get(name["wording"])
        if not term or text != expected or (name["wording"] == "capitalised" and text == term):
            problems.append(f"group {group['group']}: {text!r} does not follow from {term!r}")
    return problems


def test_the_sample_release_names_its_groups_by_the_rule(atlas: dict[str, bytes]) -> None:
    document = json.loads(_file(atlas, "groups"))
    assert document["format"] == "groups/2"
    assert json.loads(atlas["manifest.json"])["files"]["groups"]["format"] == "groups/2"
    assert _group_name_problems(document) == []
    assert any(g["name"] is not None for g in document["groups"])


def test_the_built_full_release_names_its_groups_by_the_rule() -> None:
    folder = FORGE_ROOT.parent / "build" / "release" / "atlas-full"
    if not (folder / "manifest.json").exists():
        pytest.skip("the full release is not built here; corepack pnpm forge:full builds it")
    manifest = json.loads((folder / "manifest.json").read_text())
    entry = manifest["files"]["groups"]
    document = json.loads((folder / entry["path"]).read_bytes())
    assert entry["format"] == document["format"] == "groups/2"
    assert _group_name_problems(document) == []
    # Counted when the map was computed, so it moves with the map and not with this stage.
    recorded = read_derived().artifact(MAP_ID).provenance["groups"]
    assert isinstance(recorded, dict)
    assert len(document["groups"]) == recorded["count"]


def _with_name(groups: Table, group: int, term: Term | None) -> Table:
    """The groups table with one group's name changed, as a faulty naming stage could write it."""
    columns = {name: groups.column(name) for name in groups.schema.column_names}
    row = columns["group"].index(group)
    text, wording = shown_text(term) if term is not None else (None, None)
    changed = {
        "label": text,
        "label_wording": wording,
        "label_source": term.source if term is not None else None,
        "label_term_id": term.term_id if term is not None else None,
        "label_term": term.name if term is not None else None,
    }
    for name, value in changed.items():
        columns[name][row] = value
    return build_table(GROUPS, columns)


def test_the_naming_check_refuses_each_way_a_stage_could_break_the_rule(
    sample: BuildResult,
) -> None:
    # In the sample the earlier rule, each group's most significant term, picks the
    # same terms as this one, so a stage that dropped the rule would build the same
    # files here. On the whole proteome the check is what stops it.
    check = next(c for c in GROUPS_STAGE.checks if c.name == "groups: names follow the naming rule")

    groups, terms = sample.tables[GROUPS.name], sample.tables[GROUP_TERMS.name]

    def problems(groups: Table, terms: Table = terms) -> tuple[str, ...]:
        changed = {GROUPS.name: groups, GROUP_TERMS.name: terms}
        outcome = check.run(CheckContext({**sample.tables, **changed}, {}))
        return () if outcome.passed else outcome.examples

    assert problems(groups) == ()
    columns = [terms.column(c) for c in ("group", "rank", "source", "term_id", "term")]
    ranked = [
        (int(str(g)), Term(str(s), str(i), str(t)))
        for g, rank, s, i, t in zip(*columns, strict=True)
        if rank is not None
    ]
    holders = {
        name_key(str(text)): int(str(g))
        for g, text in zip(groups.column("group"), groups.column("label"), strict=True)
        if text is not None
    }

    group, term = next((g, t) for g, t in ranked if is_broad(t))
    broad = problems(_with_name(groups, group, term))
    assert f"group {group}: {shown_text(term)[0]!r} is a broad term" in broad

    # Whether two groups of the sample rank one term changes with the data, so give one
    # named group's term to another.
    low, high = sorted(holders.values())[:2]
    row, term = next(
        (i, Term(str(s), str(t), str(name)))
        for i, (g, rank, s, t, name) in enumerate(zip(*columns, strict=True))
        if g == low and rank is not None
    )
    shared = {
        name: [*terms.column(name), high if name == "group" else terms.column(name)[row]]
        for name in terms.schema.column_names
    }
    both = _with_name(_with_name(groups, low, term), high, term)
    said = problems(both, build_table(GROUP_TERMS, shared))
    assert f"groups {low} and {high} share {shown_text(term)[0]!r}" in said

    group = min(holders.values())
    label = groups.column("label")[groups.column("group").index(group)]
    unnamed = problems(_with_name(groups, group, None))
    assert f"group {group} would rather be {label!r}, which no group is" in unnamed


def _with_place(groups: Table, group: int, **changed: object) -> Table:
    columns = {name: groups.column(name) for name in groups.schema.column_names}
    row = columns["group"].index(group)
    for name, value in changed.items():
        columns[name][row] = value
    return build_table(GROUPS, columns)


def _place_problems(tables: dict[str, Table]) -> tuple[str, ...]:
    name = "groups: names stand among their own proteins"
    check = next(c for c in GROUPS_STAGE.checks if c.name == name)
    outcome = check.run(CheckContext(tables, {}))
    return () if outcome.passed else outcome.examples


def test_a_name_off_its_own_proteins_stops_the_build(sample: BuildResult) -> None:
    groups, positions = sample.tables[GROUPS.name], sample.tables["map_positions"]
    assert _place_problems({**sample.tables}) == ()
    at = {
        str(a): (x, y, g)
        for a, x, y, g in zip(
            *(positions.column(c) for c in ("accession", "x", "y", "group")), strict=True
        )
        if g is not None
    }
    group = next(
        int(str(g))
        for g, size, label in zip(
            *(groups.column(c) for c in ("group", "size", "label")), strict=True
        )
        if label is not None and int(str(size)) > 2
    )
    members = [(float(str(x)), float(str(y))) for x, y, g in at.values() if g == group]
    mean = {
        "place_x": sum(x for x, _ in members) / len(members),
        "place_y": sum(y for _, y in members) / len(members),
    }
    moved = _place_problems({**sample.tables, GROUPS.name: _with_place(groups, group, **mean)})
    assert "does not stand on one of its own proteins" in moved[0]

    stranger, (x, y, _) = next((a, p) for a, p in at.items() if p[2] != group)
    elsewhere = _with_place(groups, group, place_accession=stranger, place_x=x, place_y=y)
    wrong = _place_problems({**sample.tables, GROUPS.name: elsewhere})
    assert "does not stand on one of its own proteins" in wrong[0]

    counted = _with_place(groups, group, place_own=25)
    assert "recorded as 25" in _place_problems({**sample.tables, GROUPS.name: counted})[0]


def test_a_large_group_whose_name_is_outnumbered_stops_the_build() -> None:
    """The sample's groups are too small for this, so a made-up map: 20 dots among 30 others."""
    accessions = [f"P{i:05d}" for i in range(50)]
    membership = [0 if i % 5 < 2 else 1 for i in range(50)]
    line = [float(i) for i in range(50)]
    count = len(accessions)
    positions = build_table(
        MAP_POSITIONS,
        {
            "accession": [*accessions],
            "placed": [True] * count,
            "x": [*line],
            "y": [0.0] * count,
            "group": [*membership],
            "pinned_vector_sha256": ["0" * 64] * count,
        },
    )
    places = name_places(
        {a: (x, 0.0) for a, x in zip(accessions, line, strict=True)},
        dict(zip(accessions, membership, strict=True)),
    )

    def groups(label: str | None) -> Table:
        columns: dict[str, list[object]] = {name: [None, None] for name in GROUPS.column_names}
        columns |= {
            "group": [0, 1],
            "size": [20, 30],
            "label": [label, None],
            "place_accession": [places[g].accession for g in (0, 1)],
            "place_x": [places[g].x for g in (0, 1)],
            "place_y": [places[g].y for g in (0, 1)],
            "place_nearest": [25, 25],
            "place_own": [places[g].own for g in (0, 1)],
        }
        return build_table(GROUPS, columns)

    found = _place_problems({"groups": groups("Scattered"), "map_positions": positions})
    assert "only" in found[0]
    assert "of the 25 nearest proteins are its own" in found[0]
    # Without a name nothing is written on the map, so nothing misleads.
    assert _place_problems({"groups": groups(None), "map_positions": positions}) == ()


def test_the_other_names_file_holds_each_proteins_own_names_in_row_order(
    sample: BuildResult, atlas: dict[str, bytes]
) -> None:
    document = json.loads(_file(atlas, "other-names"))
    assert document["format"] == "other-names/1"
    assert document["kind"] == "curated"
    rows = [r["accession"] for r in json.loads(_file(atlas, "proteins"))["rows"]]
    assert len(document["names"]) == len(rows)
    bits = {s["id"]: s["bit"] for s in document["sources"]}
    ledger = json.loads(atlas["manifest.json"])["sources"]
    assert all(s["source"] in ledger for s in document["sources"])
    table = sample.tables["other_names"]
    recorded: dict[str, list[object]] = {a: [] for a in rows}
    for a, name, given in zip(
        *(table.column(c) for c in ("accession", "name", "given_by")), strict=True
    ):
        assert isinstance(given, list)
        recorded[str(a)] += [name, sum(bits[str(s)] for s in given)]
    assert document["names"] == [recorded[a] for a in rows]
    tp53 = document["names"][rows.index("P04637")]
    assert tp53[tp53.index("P53") + 1] == bits["uniprot_gene"] + bits["hgnc_alias"]


def test_the_closest_file_holds_each_proteins_own_ten_in_row_order(
    sample: BuildResult, atlas: dict[str, bytes]
) -> None:
    rows = [r["accession"] for r in json.loads(_file(atlas, "proteins"))["rows"]]
    unplaced = {u["accession"] for u in json.loads(_file(atlas, "unplaced"))["rows"]}
    pack = _file(atlas, "closest-pack")
    assert len(pack) == 60 * len(rows)
    table = sample.tables["closest_proteins"]
    listed: dict[str, list[tuple[object, int]]] = {a: [] for a in rows}
    for a, other, similarity in zip(
        *(table.column(c) for c in ("accession", "closest", "similarity")), strict=True
    ):
        assert isinstance(similarity, float)
        listed[str(a)].append((other, round(similarity * 10_000)))
    for row, accession in enumerate(rows):
        slots = struct.unpack_from("<10I10h", pack, 60 * row)
        if accession in unplaced:
            assert slots == (0xFFFFFFFF,) * 10 + (0,) * 10
        else:
            assert [(rows[r], s) for r, s in zip(slots[:10], slots[10:], strict=True)] == (
                listed[accession]
            )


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
    with pytest.raises(BuildError, match="run: python -m forge derive map"):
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
