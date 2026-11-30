import json
from pathlib import Path
from typing import Any

import pytest

from forge.release_names import is_content_hashed, is_release_name, is_servable

# Shared with packages/protocol's TypeScript tests.
VECTORS = Path(__file__).resolve().parents[3] / "packages/protocol/vectors/release-file-names.json"


def _load(kind: str) -> list[dict[str, Any]]:
    document = json.loads(VECTORS.read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = document[kind]
    return entries


def test_the_shared_vectors_are_not_trivially_small() -> None:
    names = _load("names")
    assert sum(1 for v in names if v["served"]) >= 5
    assert sum(1 for v in names if not v["served"]) >= 10
    assert len(_load("releases")) >= 5


@pytest.mark.parametrize("vector", _load("names"), ids=lambda v: repr(v["name"]))
def test_classifies_file_names_like_the_worker(vector: dict[str, Any]) -> None:
    assert is_content_hashed(vector["name"]) is vector["hashed"], vector["why"]
    assert is_servable(vector["name"]) is vector["served"], vector["why"]


@pytest.mark.parametrize("vector", _load("releases"), ids=lambda v: repr(v["name"]))
def test_judges_release_names_like_the_worker(vector: dict[str, Any]) -> None:
    assert is_release_name(vector["name"]) is vector["valid"], vector["why"]
