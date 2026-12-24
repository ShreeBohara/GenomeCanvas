from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from forge.__main__ import DERIVED_RESULTS
from forge.pipeline.derived import (
    DERIVED_FORMAT,
    RECOMPUTE,
    format_derived,
    parse_derived,
    read_derived,
    resolve_derived,
    stale_inputs,
)
from forge.pipeline.lock import Artifact, Lock, LockError, Variant

DATA = b"pinned bytes"
SHA = hashlib.sha256(DATA).hexdigest()
UPSTREAM = "a" * 64


def _document(**changes: object) -> str:
    variant = {"path": "derived/layout.bin", "bytes": len(DATA), "sha256": SHA}
    artifact: dict[str, object] = {
        "description": "A layout.",
        "inputs": {"embeddings": UPSTREAM},
        "provenance": {"command": "python -m forge derive map", "seed": 42},
        "full": variant,
        "sample": variant,
    }
    artifact.update(changes)
    return json.dumps({"format": DERIVED_FORMAT, "artifacts": {"layout": artifact}})


def _lock(sha: str) -> Lock:
    full = Variant(1, sha, "https://example.org/e.h5", None, None, None)
    sample = Variant(1, sha, None, "snapshots/e.h5", None, None)
    return Lock(
        {
            "embeddings": Artifact(
                "embeddings", "uniprot", "2026_04", "E.", {"full": full, "sample": sample}
            )
        }
    )


def test_a_well_formed_lock_round_trips() -> None:
    derived = parse_derived(_document())
    assert parse_derived(format_derived(derived)) == derived
    assert derived.artifact("layout").provenance["seed"] == 42


@pytest.mark.parametrize(
    "changes",
    [
        {"inputs": {}},
        {"provenance": {}},
        {"full": {"path": "/abs/layout.bin", "bytes": 1, "sha256": SHA}},
        {"full": {"path": "snapshots/layout.bin", "bytes": 1, "sha256": SHA}},
        {"full": {"path": "derived/layout.bin", "bytes": 1, "sha256": "X" * 64}},
        {"colour": "blue"},
    ],
)
def test_malformed_entries_are_refused(changes: dict[str, object]) -> None:
    with pytest.raises(LockError):
        parse_derived(_document(**changes))


def test_an_artifact_computed_from_other_downloads_is_stale() -> None:
    artifact = parse_derived(_document()).artifact("layout")
    assert stale_inputs(artifact, _lock(UPSTREAM)) == []
    problems = stale_inputs(artifact, _lock("b" * 64))
    assert len(problems) == 1
    assert "compute it again" in problems[0]


def test_bytes_that_differ_from_the_lock_are_refused(tmp_path: Path) -> None:
    artifact = parse_derived(_document()).artifact("layout")
    (tmp_path / "derived").mkdir()
    (tmp_path / "derived" / "layout.bin").write_bytes(DATA)
    assert resolve_derived(artifact, "full", tmp_path).read_bytes() == DATA
    (tmp_path / "derived" / "layout.bin").write_bytes(DATA + b"!")
    with pytest.raises(LockError, match="changes only through the command"):
        resolve_derived(artifact, "full", tmp_path)


def test_a_stale_result_names_a_command_that_exists() -> None:
    for artifact_id in read_derived().artifacts:
        command, what = RECOMPUTE[artifact_id].split()
        assert command == "derive"
        assert what in DERIVED_RESULTS
