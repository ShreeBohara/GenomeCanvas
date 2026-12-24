from __future__ import annotations

import re
from pathlib import Path

import pytest

from forge.pipeline.folder import replace_release

OWN = re.compile(r"\A(?:manifest|[a-z]+\.\d)\.json\Z")
FIRST = {"manifest.json": b"1", "a.1.json": b"a", "b.1.json": b"b"}
SECOND = {"manifest.json": b"2", "a.1.json": b"a", "b.2.json": b"c"}


def _contents(folder: Path) -> dict[str, bytes]:
    return {p.name: p.read_bytes() for p in folder.iterdir()}


def test_a_new_release_takes_the_place_of_the_old_and_nothing_else(tmp_path: Path) -> None:
    replace_release(FIRST, tmp_path, OWN)
    (tmp_path / "notes.txt").write_bytes(b"mine")
    replace_release(SECOND, tmp_path, OWN)
    assert _contents(tmp_path) == {**SECOND, "notes.txt": b"mine"}


def test_a_full_disk_leaves_the_last_release_whole(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    replace_release(FIRST, tmp_path, OWN)
    write = Path.write_bytes

    def full(self: Path, data: bytes) -> int:
        if data == SECOND["b.2.json"]:
            raise OSError(28, "No space left on device")
        return write(self, data)

    monkeypatch.setattr(Path, "write_bytes", full)
    with pytest.raises(OSError, match="No space left"):
        replace_release(SECOND, tmp_path, OWN)
    assert _contents(tmp_path) == FIRST


def test_a_release_without_a_manifest_is_refused_before_anything_is_touched(
    tmp_path: Path,
) -> None:
    replace_release(FIRST, tmp_path, OWN)
    with pytest.raises(ValueError, match="manifest"):
        replace_release({"a.2.json": b"x"}, tmp_path, OWN)
    assert _contents(tmp_path) == FIRST
