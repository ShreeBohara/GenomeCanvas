from __future__ import annotations

from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from forge.ledger import Source
from forge.pipeline.lock import Artifact, Variant
from forge.pipeline.releases import (
    HGNC_SET,
    KEYWORD_LIST,
    ReleaseError,
    SourceRelease,
    parse_keyword_release,
    settle_releases,
)

HEADER = "Name:        keywlist.txt\nRelease:     2026_04 of 04-Nov-2026\n"
VARIANT = Variant(1, "0" * 64, None, "x", None, None)
UNIPROT = Source(
    id="uniprot",
    name="UniProt",
    version="{release}",
    url="https://www.uniprot.org",
    licence="CC-BY-4.0",
    licence_url="https://www.uniprot.org/help/license",
    checked=date(2026, 11, 25),
    attribution="Release {release} ({released}).",
    in_use=True,
    status="verified",
)


def _artifact(artifact_id: str, source: str, release: str) -> tuple[Artifact, Variant]:
    return Artifact(artifact_id, source, release, "A file.", {}), VARIANT


def _uniprot(
    tmp_path: Path, header: str = HEADER, xml: str = "2026_04", keywords: str = "2026_04"
) -> tuple[Source, SourceRelease, list[str]]:
    path = tmp_path / "keywlist.txt"
    path.write_text(header, encoding="utf-8")
    sources, releases, problems = settle_releases(
        {"uniprot": UNIPROT},
        {
            "xml": _artifact("xml", "uniprot", xml),
            KEYWORD_LIST: _artifact(KEYWORD_LIST, "uniprot", keywords),
        },
        {"xml": tmp_path / "xml", KEYWORD_LIST: path},
    )
    return sources["uniprot"], releases["uniprot"], list(problems)


def test_a_reader_sees_the_version_and_date_the_file_states(tmp_path: Path) -> None:
    source, release, problems = _uniprot(tmp_path)
    assert problems == []
    assert source.version == "2026_04"
    assert source.attribution == "Release 2026_04 (4 November 2026)."
    assert release == SourceRelease("2026_04", date(2026, 11, 4))


def test_a_file_of_another_release_than_the_lock_says_is_a_problem(tmp_path: Path) -> None:
    newer = HEADER.replace("2026_04 of 04-Nov", "2026_05 of 02-Dec")
    assert _uniprot(tmp_path, newer)[2] == [
        "uniprot: the lock says 2026_04, but uniprot_keywords says it is from 2026_05"
    ]


def test_files_of_two_releases_are_a_problem(tmp_path: Path) -> None:
    (problem,) = _uniprot(tmp_path, xml="2026_05")[2]
    assert "files of two releases: uniprot_keywords 2026_04, xml 2026_05" in problem


def test_a_file_that_no_longer_names_its_release_is_a_problem(tmp_path: Path) -> None:
    assert _uniprot(tmp_path, "Name: keywlist.txt\n")[2] == [
        "uniprot: the keyword list's header names no UniProt release"
    ]
    with pytest.raises(ReleaseError):
        parse_keyword_release(HEADER.replace("Nov", "Now"))


@pytest.mark.parametrize(("newest", "fine"), [("2026-10-05", True), ("2026-10-07", False)])
def test_an_hgnc_archive_holds_no_change_made_after_its_date(
    tmp_path: Path, newest: str, fine: bool
) -> None:
    path = tmp_path / "hgnc.tsv"
    path.write_text(f"hgnc_id\tdate_modified\nHGNC:1\t2026-01-02\nHGNC:2\t{newest}\nHGNC:3\t\n")
    row = replace(UNIPROT, id="hgnc", attribution="Archive of {released}.")
    sources, _, problems = settle_releases(
        {"hgnc": row}, {HGNC_SET: _artifact(HGNC_SET, "hgnc", "2026-10-06")}, {HGNC_SET: path}
    )
    assert (list(problems) == []) is fine
    assert sources["hgnc"].attribution == "Archive of 6 October 2026."


def test_a_source_that_states_no_date_cannot_promise_one(tmp_path: Path) -> None:
    row = replace(UNIPROT, id="other", version="v6")
    artifact = {"a": _artifact("a", "other", "v6")}
    _, _, problems = settle_releases({"other": row}, artifact, {"a": tmp_path})
    assert problems == ["other: nothing fills the attribution 'Release v6 ({released}).'"]
