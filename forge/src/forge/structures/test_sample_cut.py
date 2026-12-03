"""Exercise the ordinary sample command with a two-prediction reference tar."""

from __future__ import annotations

import gzip
import shutil
import tarfile
from dataclasses import replace
from pathlib import Path

import pytest

from forge import cli_sample
from forge.pipeline.derived import DEFAULT_DERIVED, DerivedLock, format_derived, read_derived
from forge.pipeline.lock import DEFAULT_LOCK, FORGE_ROOT, Lock, format_lock, read_lock, sha256_file
from forge.sample import format_accession_list
from forge.structures import inputs


def test_sample_cut_repins_both_structure_sources_and_accounts_for_absence(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cache = tmp_path / "cache"
    downloads = cache / "downloads"
    downloads.mkdir(parents=True)
    (tmp_path / "snapshots").mkdir()
    (tmp_path / "derived").mkdir()
    list_path = tmp_path / "snapshots/sample-accessions.tsv"
    lock_path = tmp_path / DEFAULT_LOCK.name
    derived_path = tmp_path / DEFAULT_DERIVED.name
    original = read_lock()
    artifacts = dict(original.artifacts)
    for key, artifact in artifacts.items():
        source = tmp_path / key
        if key == cli_sample.STRUCTURE_ARCHIVE:
            with tarfile.open(source, "w", format=tarfile.USTAR_FORMAT) as tar:
                for member in sorted(Path(__file__).with_name("fixtures").glob("*.gz")):
                    tar.add(member, arcname=member.name, recursive=False)
        else:
            snapshot = FORGE_ROOT / str(artifact.variant("sample").path)
            if key in {"hgnc_complete_set", "uniprot_keywords"}:
                source.write_bytes(gzip.decompress(snapshot.read_bytes()))
            else:
                shutil.copyfile(snapshot, source)
        size, digest = sha256_file(source)
        source.replace(downloads / digest)
        full = replace(artifact.variant("full"), bytes=size, sha256=digest)
        artifacts[key] = replace(artifact, variants={**artifact.variants, "full": full})
    lock_path.write_text(format_lock(Lock(artifacts)))
    derived = read_derived()
    supplement = derived.artifact(cli_sample.STRUCTURE_SUPPLEMENT)
    full_path = supplement.variant("full").path
    shutil.copyfile(FORGE_ROOT / full_path, tmp_path / full_path)
    supplement = replace(
        supplement, inputs={key: artifacts[key].variant("full").sha256 for key in supplement.inputs}
    )
    derived_path.write_text(format_derived(DerivedLock({supplement.id: supplement})))
    monkeypatch.setattr(cli_sample, "FORGE_ROOT", tmp_path)
    monkeypatch.setattr(cli_sample, "ACCESSION_LIST", list_path)
    monkeypatch.setattr(cli_sample, "DEFAULT_LOCK", lock_path)
    monkeypatch.setattr(cli_sample, "DEFAULT_DERIVED", derived_path)
    monkeypatch.setattr(cli_sample, "read_lock", lambda: read_lock(lock_path))
    monkeypatch.setattr(inputs, "read_lock", lambda: read_lock(lock_path))
    monkeypatch.setattr(cli_sample, "read_derived", lambda: read_derived(derived_path))
    monkeypatch.setattr(cli_sample, "cut_sample_map", lambda _: None)

    selected = {"P62805", "I3L3L1", "A0A024RBG1"}
    list_path.write_text(format_accession_list({a: ["sample"] for a in selected}))
    assert cli_sample.cut(cache) == 0
    archive_pin = read_lock(lock_path).artifact(cli_sample.STRUCTURE_ARCHIVE).variant("sample")
    sup_pin = read_derived(derived_path).artifact(supplement.id).variant("sample")
    for pin, expected in ((archive_pin, {"P62805"}), (sup_pin, {"I3L3L1"})):
        path = tmp_path / str(pin.path)
        assert (pin.bytes, pin.sha256) == sha256_file(path)
        assert {
            m.accession for m in inputs.read_snapshot(path, expected_accessions=selected)
        } == expected
        # Both of these omitted proteins lack a model in the test tar. Looking
        # only at the set of present models would incorrectly accept the swap.
        changed = (selected - {"A0A024RBG1"}) | {"P04637"}
        with pytest.raises(ValueError, match="different sample selection"):
            list(inputs.read_snapshot(path, expected_accessions=changed))
    list_path.write_text(format_accession_list({"I3L3L1": ["sample"]}))
    assert cli_sample.cut(cache) == 0
    archive_pin = read_lock(lock_path).artifact(cli_sample.STRUCTURE_ARCHIVE).variant("sample")
    assert (
        list(inputs.read_snapshot(tmp_path / str(archive_pin.path), expected_accessions={"I3L3L1"}))
        == []
    )
