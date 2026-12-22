"""The only module in the Forge that opens a network connection.

It downloads a pinned file into the cache, hashing while it writes, and keeps
it only if the bytes are the ones the lock names. A file already in the cache
under its hash is never fetched again. `head` exists for refreshing the lock;
a build never calls it.
"""

from __future__ import annotations

import hashlib
import http.client
import re
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from http.client import HTTPResponse
from pathlib import Path
from typing import BinaryIO, Final

from forge.pipeline.lock import LockError, Variant

USER_AGENT: Final = "GenomeCanvas-Forge/0.1 (open-source data pipeline)"
TIMEOUT_SECONDS: Final = 120
# Seconds to wait before each continuation of a cut download. Its length is the
# number of continuations: five, so a host that keeps cutting is given up on
# after about five minutes of waiting, not after hours.
RETRY_WAITS: Final = (5.0, 15.0, 45.0, 90.0, 180.0)

_CONTENT_RANGE: Final = re.compile(r"bytes (\d+)-(\d+)/(\d+|\*)")

# Opens `url`. Above zero, `start` asks for the bytes from there on, and only if the
# file is still the one the validator (an `ETag` or a `Last-Modified`) names.
Opener = Callable[[str, int, str | None], HTTPResponse]


class IncompleteDownloadError(OSError):
    """The connection ended before the whole file arrived, and it could not be continued."""


class StorageError(RuntimeError):
    """The file could not be written here: a full disk, or a folder that refuses it.

    Not an `OSError`, so that a caller which answers a failed host by trying another
    does not answer a full disk by downloading the file again.
    """


class UpstreamChangedError(LockError):
    """A host served a whole file whose bytes are not the ones the lock names."""


@dataclass(frozen=True, slots=True)
class Fetched:
    path: Path
    bytes: int
    sha256: str
    headers: dict[str, str]
    # What the host said the whole file weighs, or None where it did not say.
    expected_bytes: int | None = None


def _request(
    url: str, start: int, validator: str | None = None, method: str = "GET"
) -> urllib.request.Request:
    headers = {"User-Agent": USER_AGENT}
    if start > 0:
        headers["Range"] = f"bytes={start}-"
        if validator is not None:
            # The host then answers 200 with the whole file if it holds another one now.
            headers["If-Range"] = validator
    return urllib.request.Request(url, method=method, headers=headers)  # noqa: S310 - callers check the scheme


def _open(
    url: str, start: int = 0, validator: str | None = None, method: str = "GET"
) -> HTTPResponse:
    if not url.startswith("https://"):
        raise LockError(f"refusing to fetch {url}: only https URLs are allowed")
    response: HTTPResponse = urllib.request.urlopen(  # noqa: S310 - https only, checked above
        _request(url, start, validator, method), timeout=TIMEOUT_SECONDS
    )
    return response


def _announced_size(response: HTTPResponse) -> int | None:
    """The whole file's size as the response states it, or None if it states none."""
    if response.status == 206:
        found = _CONTENT_RANGE.fullmatch(response.headers.get("Content-Range", ""))
        return int(found.group(3)) if found is not None and found.group(3) != "*" else None
    length = response.headers.get("Content-Length")
    return int(length) if length is not None and length.isdigit() else None


def _validator(response: HTTPResponse) -> str | None:
    """What names this exact file at the host: a strong `ETag`, or else its `Last-Modified`."""
    tag = response.headers.get("ETag")
    if tag is not None and not tag.startswith("W/"):
        return tag
    modified: str | None = response.headers.get("Last-Modified")
    return modified


def _continues(response: HTTPResponse, start: int, total: int | None, validator: str) -> bool:
    """Whether a 206 answer carries the rest of the file the first answer began."""
    found = _CONTENT_RANGE.fullmatch(response.headers.get("Content-Range", ""))
    if found is None or int(found.group(1)) != start:
        return False
    announced = _announced_size(response)
    if None not in (announced, total) and announced != total:
        return False
    # A host that ignores `If-Range` still says which file it is sending from.
    return _validator(response) in (None, validator)


@contextmanager
def _storing(path: Path) -> Iterator[None]:
    try:
        yield
    except OSError as error:
        raise StorageError(f"could not write {path}: {error}") from error


def _copy(response: HTTPResponse, out: BinaryIO, digest: hashlib._Hash) -> tuple[int, str | None]:
    """Copy a response to `out`, hashing it; say how the connection failed, if it did.

    Only reading is guarded: a failed write is not the host's doing and is left to rise.
    """
    written = 0
    while True:
        try:
            chunk = response.read(1 << 20)
        except (OSError, http.client.HTTPException) as error:
            return written, f"the connection failed: {error}"
        if not chunk:
            return written, None
        out.write(chunk)
        digest.update(chunk)
        written += len(chunk)


def fetch_unpinned(
    url: str,
    destination: Path,
    *,
    opener: Opener = _open,
    sleep: Callable[[float], None] = time.sleep,
    waits: tuple[float, ...] = RETRY_WAITS,
    log: Callable[[str], None] = print,
) -> Fetched:
    """Download a URL to `destination`, returning its size, hash and response headers.

    A connection that ends before the announced size is continued with a `Range`
    request from the bytes already written, hashing on as it appends. `If-Range` keeps
    the two halves from being of different files: a host whose file has changed since the
    first answer, one that ignores `Range` and one that never named its file are all asked
    for the whole file again. If it still cannot be finished this raises
    `IncompleteDownloadError`, and if it cannot be written here, `StorageError`; neither
    leaves anything behind. A host that announces no size is believed at its word here;
    the caller's lock is then the only judge.
    """
    partial = destination.with_name(destination.name + ".partial")
    with _storing(destination.parent):
        destination.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    received = 0
    total: int | None = None
    validator: str | None = None
    headers: dict[str, str] = {}
    resumes = 0
    try:
        while True:
            reason: str | None = None
            start_again = False
            response: HTTPResponse | None = None
            try:
                response = opener(url, received, validator)
            except urllib.error.HTTPError as error:
                if received == 0 and resumes == 0:
                    raise
                reason = f"the host answered {error.code} to the request to continue"
                # 416: the offset is past what the host holds, so what we have is no part of it.
                start_again = error.code == 416
            except OSError as error:
                if received == 0 and resumes == 0:
                    raise
                reason = f"could not reconnect: {error}"
            if response is not None:
                with response:
                    if received > 0 and response.status != 206:
                        changed = _validator(response) != validator
                        log(
                            f"{url}: "
                            + (
                                "the host's file has changed since the download began"
                                if changed
                                else f"the host did not continue from byte {received}"
                            )
                            + "; starting again"
                        )
                        digest, received = hashlib.sha256(), 0
                    if received > 0 and not (
                        validator is not None and _continues(response, received, total, validator)
                    ):
                        # The rest of some other file, or of another part of this one.
                        reason = "the host offered to continue a different file"
                        start_again = True
                    else:
                        if received == 0:
                            headers = {k.lower(): v for k, v in response.headers.items()}
                            total = _announced_size(response)
                            validator = _validator(response)
                        with (
                            _storing(partial),
                            partial.open("wb" if received == 0 else "ab") as out,
                        ):
                            written, reason = _copy(response, out, digest)
                        received += written
                if reason is None:
                    if total is None or received >= total:
                        break
                    reason = "the connection closed early"
            if resumes >= len(waits):
                raise IncompleteDownloadError(
                    f"{url}: stopped after {received} of {total} bytes ({reason}), "
                    f"and {resumes} attempts to continue did not finish it"
                )
            if received > 0 and validator is None:
                # Nothing to hold the host to, so the halves could be of two files.
                start_again = True
            log(
                f"{url}: stopped after {received} of {total} bytes ({reason}); "
                f"continuing from byte {0 if start_again else received} in {waits[resumes]:.0f} s"
            )
            sleep(waits[resumes])
            resumes += 1
            if start_again:
                digest, received, validator = hashlib.sha256(), 0, None
        with _storing(destination):
            partial.replace(destination)
    except BaseException:
        partial.unlink(missing_ok=True)
        raise
    return Fetched(destination, received, digest.hexdigest(), headers, total)


def fetch_pinned(
    variant: Variant,
    downloads: Path,
    label: str,
    *,
    opener: Opener = _open,
    sleep: Callable[[float], None] = time.sleep,
    waits: tuple[float, ...] = RETRY_WAITS,
    log: Callable[[str], None] = print,
) -> Path:
    """The cached file for a pinned variant, downloading it first if it is not cached.

    Raises `IncompleteDownloadError` when the host could not deliver the whole file,
    `UpstreamChangedError` when it delivered a whole file that is not the locked one, and
    `StorageError` when the file could not be written here.
    """
    if variant.url is None:
        raise LockError(f"{label}: has no URL to download from")
    target = downloads / variant.sha256
    if target.exists():
        return target
    staging = downloads / "incoming" / variant.sha256
    fetched = fetch_unpinned(variant.url, staging, opener=opener, sleep=sleep, waits=waits, log=log)
    if fetched.bytes == variant.bytes and fetched.sha256 == variant.sha256:
        staging.replace(target)
        return target
    staging.unlink()
    got = f"{fetched.bytes} bytes with SHA-256 {fetched.sha256}"
    locked = f"{variant.bytes} bytes with SHA-256 {variant.sha256}"
    if fetched.expected_bytes is None and fetched.bytes < variant.bytes:
        # No Content-Length: only the lock's size says this file is short, and a cut
        # cannot be told from a change. It is reported as a cut, since a cut is the
        # more common cause and the caller's remedy (another host) is the same.
        raise IncompleteDownloadError(
            f"{label}: {variant.url} ended after {fetched.bytes} of the {variant.bytes} bytes the "
            "lock names, and sent no Content-Length, so a cut cannot be told from a change "
            "(found by the lock's size, not by the host); nothing was kept."
        )
    if fetched.bytes == variant.bytes:
        detail = f"its SHA-256 is {fetched.sha256} where the lock names {variant.sha256}"
    else:
        detail = f"it is {got} where the lock names {locked}"
    raise UpstreamChangedError(
        f"{label}: {variant.url} served the whole file, but {detail}: upstream has changed; "
        "nothing was kept."
    )


def head(url: str) -> dict[str, str]:
    with _open(url, method="HEAD") as response:
        return {k.lower(): v for k, v in response.headers.items()}
