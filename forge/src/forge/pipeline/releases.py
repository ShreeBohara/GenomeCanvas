"""Which release of each source a build read, taken from the files and the lock, never typed.

The version a reader sees comes from here. The lock says which release each pinned file is
from, and where a file says so itself the two must agree: the header of UniProt's keyword
list names its release and date, and HGNC's archive holds no change made after its date. The
UniProt stage also compares the newest entry it read with that date. The ledger's text says
where the version and the date go, as `{release}` and `{released}`.
"""

from __future__ import annotations

import csv
import gzip
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import date
from pathlib import Path
from typing import Final

from forge.ledger import Source
from forge.pipeline.lock import Artifact, Variant

KEYWORD_LIST: Final = "uniprot_keywords"
HGNC_SET: Final = "hgnc_complete_set"

# Not strptime: its month names follow the machine's language.
_MONTHS: Final = (
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)
_KEYWORD_RELEASE: Final = re.compile(
    r"^Release: +(\d{4}_\d{2}) of (\d{2})-([A-Z][a-z]{2})-(\d{4})$", re.MULTILINE
)
_HEADER_BYTES: Final = 4_096


class ReleaseError(ValueError):
    """A file does not say which release it is from, where its source always does."""


@dataclass(frozen=True, slots=True)
class SourceRelease:
    version: str
    released: date | None = None


def written_date(day: date) -> str:
    return f"{day.day} {_MONTHS[day.month - 1]} {day.year}"


def _text(path: Path, limit: int = -1) -> str:
    """The file's text, or its first `limit` bytes; the sample's files are zipped."""
    with path.open("rb") as stream:
        zipped = stream.read(2) == b"\x1f\x8b"
    with gzip.open(path, "rb") if zipped else path.open("rb") as stream:
        # A limit may cut a letter in two.
        return stream.read(limit).decode("utf-8", "ignore" if limit >= 0 else "strict")


def parse_keyword_release(header: str) -> SourceRelease:
    """The release and its date, from the header UniProt writes on `keywlist.txt`."""
    match = _KEYWORD_RELEASE.search(header)
    months = {name[:3]: i for i, name in enumerate(_MONTHS, start=1)}
    if match is None or match[3] not in months:
        raise ReleaseError("the keyword list's header names no UniProt release")
    return SourceRelease(match[1], date(int(match[4]), months[match[3]], int(match[2])))


def read_keyword_release(path: Path) -> SourceRelease:
    return parse_keyword_release(_text(path, _HEADER_BYTES))


def newest_hgnc_change(text: str) -> date:
    changes = [
        row["date_modified"]
        for row in csv.DictReader(text.splitlines(), delimiter="\t")
        if row.get("date_modified")
    ]
    if not changes:
        raise ReleaseError("HGNC's file gives no gene a date of change")
    return date.fromisoformat(max(changes))


def _settle(
    source: Source,
    pinned: Mapping[str, tuple[Artifact, Variant]],
    paths: Mapping[str, Path],
) -> tuple[SourceRelease, list[str]]:
    releases = {a.release for a, _ in pinned.values()}
    if len(releases) > 1:
        named = ", ".join(f"{i} {a.release}" for i, (a, _) in sorted(pinned.items()))
        return SourceRelease(""), [f"{source.id}: the lock pins files of two releases: {named}"]
    (locked,) = releases
    problems: list[str] = []
    release = SourceRelease(locked)
    if KEYWORD_LIST in pinned:
        stated = read_keyword_release(paths[KEYWORD_LIST])
        if stated.version != locked:
            problems.append(
                f"{source.id}: the lock says {locked}, but {KEYWORD_LIST} says it is from "
                f"{stated.version}"
            )
        release = SourceRelease(locked, stated.released)
    if HGNC_SET in pinned:
        released = date.fromisoformat(locked)
        newest = newest_hgnc_change(_text(paths[HGNC_SET]))
        if newest > released:
            problems.append(
                f"{source.id}: the lock says {locked}, but {HGNC_SET} holds a change of {newest}"
            )
        release = SourceRelease(locked, released)
    return release, problems


def _filled(text: str | None, release: SourceRelease) -> str | None:
    if text is None:
        return None
    text = text.replace("{release}", release.version)
    if release.released is not None:
        text = text.replace("{released}", written_date(release.released))
    return text


def settle_releases(
    sources: Mapping[str, Source],
    artifacts: Mapping[str, tuple[Artifact, Variant]],
    paths: Mapping[str, Path],
) -> tuple[dict[str, Source], dict[str, SourceRelease], Sequence[str]]:
    """The ledger's rows with the version read, each source's release, and every disagreement."""
    settled = dict(sources)
    releases: dict[str, SourceRelease] = {}
    problems: list[str] = []
    for source_id, source in sources.items():
        pinned = {i: (a, v) for i, (a, v) in artifacts.items() if a.source == source_id}
        if not pinned:
            continue
        try:
            release, found = _settle(source, pinned, paths)
        except ReleaseError as error:
            release, found = SourceRelease(""), [f"{source_id}: {error}"]
        version = _filled(source.version, release)
        attribution = _filled(source.attribution, release)
        if not found and version != release.version:
            found.append(
                f"{source_id}: the lock says {release.version}, but the ledger says "
                f"{source.version}"
            )
        if not found and "{" in (attribution or ""):
            found.append(f"{source_id}: nothing fills the attribution {attribution!r}")
        problems += found
        releases[source_id] = release
        settled[source_id] = replace(source, version=version, attribution=attribution)
    return settled, releases, problems
