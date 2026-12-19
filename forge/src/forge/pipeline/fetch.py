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
from collections.abc import Callable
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

# Opens `url`, asking for the bytes from `start` on when `start` is above zero.
Opener = Callable[[str, int], HTTPResponse]


class IncompleteDownloadError(OSError):
    """The connection ended before the whole file arrived, and it could not be continued."""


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


def _request(url: str, start: int, method: str = "GET") -> urllib.request.Request:
    headers = {"User-Agent": USER_AGENT}
    if start > 0:
        headers["Range"] = f"bytes={start}-"
    return urllib.request.Request(url, method=method, headers=headers)  # noqa: S310 - callers check the scheme


def _open(url: str, start: int = 0, method: str = "GET") -> HTTPResponse:
    if not url.startswith("https://"):
        raise LockError(f"refusing to fetch {url}: only https URLs are allowed")
    response: HTTPResponse = urllib.request.urlopen(  # noqa: S310 - https only, checked above
        _request(url, start, method), timeout=TIMEOUT_SECONDS
    )
    return response


def _announced_size(response: HTTPResponse) -> int | None:
    """The whole file's size as the response states it, or None if it states none."""
    if response.status == 206:
        found = _CONTENT_RANGE.fullmatch(response.headers.get("Content-Range", ""))
        return int(found.group(3)) if found is not None and found.group(3) != "*" else None
    length = response.headers.get("Content-Length")
    return int(length) if length is not None and length.isdigit() else None


def _continues_at(response: HTTPResponse, start: int) -> bool:
    found = _CONTENT_RANGE.fullmatch(response.headers.get("Content-Range", ""))
    return response.status == 206 and found is not None and int(found.group(1)) == start


def _copy(response: HTTPResponse, out: BinaryIO, digest: hashlib._Hash) -> tuple[int, str | None]:
    """Copy a response to `out`, hashing it; say what went wrong, if anything."""
    written = 0
    try:
        while chunk := response.read(1 << 20):
            digest.update(chunk)
            out.write(chunk)
            written += len(chunk)
    except (OSError, http.client.HTTPException) as error:
        return written, f"the connection failed: {error}"
    return written, None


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
    request from the bytes already written, hashing on as it appends. A host that
    ignores `Range` is asked again from zero. If the file still cannot be finished
    this raises `IncompleteDownloadError` and leaves nothing behind. A host that announces
    no size is believed at its word here; the caller's lock is then the only judge.
    """
    destination.parent.mkdir(parents=True, exist_ok=True)
    partial = destination.with_name(destination.name + ".partial")
    digest = hashlib.sha256()
    received = 0
    total: int | None = None
    headers: dict[str, str] = {}
    resumes = 0
    try:
        while True:
            reason: str | None = None
            start_again = False
            try:
                response = opener(url, received)
            except urllib.error.HTTPError as error:
                if received == 0:
                    raise
                response = None
                reason = f"the host answered {error.code} to the request to continue"
                if error.code == 416:
                    # The offset is past what the host holds, so what we have is not a prefix of it.
                    start_again = True
            except OSError as error:
                if received == 0:
                    raise
                response = None
                reason = f"could not reconnect: {error}"
            if response is not None:
                with response:
                    if received > 0 and not _continues_at(response, received):
                        log(
                            f"{url}: the host did not continue from byte {received}; starting again"
                        )
                        digest, received = hashlib.sha256(), 0
                    if received == 0:
                        headers = {k.lower(): v for k, v in response.headers.items()}
                        total = _announced_size(response)
                    with partial.open("wb" if received == 0 else "ab") as out:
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
            log(
                f"{url}: stopped after {received} of {total} bytes ({reason}); "
                f"continuing from byte {0 if start_again else received} in {waits[resumes]:.0f} s"
            )
            sleep(waits[resumes])
            resumes += 1
            if start_again:
                digest, received = hashlib.sha256(), 0
    except BaseException:
        partial.unlink(missing_ok=True)
        raise
    partial.replace(destination)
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

    Raises `IncompleteDownloadError` when the host could not deliver the whole file, and
    `UpstreamChangedError` when it delivered a whole file that is not the locked one.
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
