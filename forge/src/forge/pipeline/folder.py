"""Replace a release folder's files so that a complete release is there at every moment.

A release's data files carry their own hash in their names and only `manifest.json` has a fixed
one. So the new data files go in beside the old, then the new manifest takes the old one's
place in one step, and only then does what the old manifest named go away. A full disk or a
stopped process before that step leaves the last good release as it was.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from pathlib import Path

from forge.release_names import MANIFEST_FILE


def _put(path: Path, data: bytes) -> None:
    if path.is_file() and path.read_bytes() == data:
        return
    # A name no release can hold, so an unfinished file is never taken for a finished one.
    partial = path.with_name(f".{path.name}.partial")
    try:
        partial.write_bytes(data)
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)


def replace_release(files: Mapping[str, bytes], out_dir: Path, own: re.Pattern[str]) -> None:
    """Write `files`, manifest last, then remove this writer's files from an earlier build."""
    if MANIFEST_FILE not in files:
        raise ValueError("a release needs its manifest")
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, data in sorted(files.items()):
        if name != MANIFEST_FILE:
            _put(out_dir / name, data)
    _put(out_dir / MANIFEST_FILE, files[MANIFEST_FILE])
    for old in out_dir.iterdir():
        if old.is_file() and old.name not in files and own.match(old.name):
            old.unlink()
