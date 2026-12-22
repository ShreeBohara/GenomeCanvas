"""The fetch module against a server on 127.0.0.1 that the test starts and stops.

Nothing here leaves the machine. The server can close the connection partway,
ignore `Range`, refuse a continuation, or announce no size, which are the ways the
Linux full build's download to EBI went wrong.
"""

from __future__ import annotations

import errno
import hashlib
import threading
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from http.client import HTTPResponse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import IO

import pytest

from forge.pipeline.fetch import (
    IncompleteDownloadError,
    Opener,
    StorageError,
    UpstreamChangedError,
    _request,
    fetch_pinned,
    fetch_unpinned,
)
from forge.pipeline.lock import Variant

pytestmark = pytest.mark.enable_socket

PAYLOAD = b"".join(hashlib.sha256(str(n).encode()).digest() for n in range(100_000))  # 3.2 MB


@dataclass
class Host:
    url: str
    ranges: list[str | None] = field(default_factory=list)
    conditions: list[str | None] = field(default_factory=list)

    def opener(self) -> Opener:
        # No proxy: a developer's environment may route even 127.0.0.1 through one.
        client = urllib.request.build_opener(urllib.request.ProxyHandler({}))

        def open_url(url: str, start: int, validator: str | None) -> HTTPResponse:
            response: HTTPResponse = client.open(_request(url, start, validator), timeout=10)
            return response

        return open_url


ETAG = '"the-file"'
MODIFIED = "Sun, 24 Aug 2025 10:51:42 GMT"
Respond = Callable[[BaseHTTPRequestHandler, int, int], None]


def _name(handler: BaseHTTPRequestHandler, etag: str | None, modified: str | None) -> None:
    if etag is not None:
        handler.send_header("ETag", etag)
    if modified is not None:
        handler.send_header("Last-Modified", modified)


def _whole(
    handler: BaseHTTPRequestHandler,
    *,
    announce: bool = True,
    body: bytes = PAYLOAD,
    etag: str | None = ETAG,
) -> None:
    handler.send_response(200)
    _name(handler, etag, None)
    if announce:
        handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _cut(
    handler: BaseHTTPRequestHandler,
    start: int,
    *,
    after: int,
    etag: str | None = ETAG,
    modified: str | None = None,
) -> None:
    """Announce the rest of the file, send `after` bytes of it, then hang up."""
    rest = PAYLOAD[start:]
    if start == 0:
        handler.send_response(200)
        handler.send_header("Content-Length", str(len(PAYLOAD)))
    else:
        handler.send_response(206)
        handler.send_header("Content-Range", f"bytes {start}-{len(PAYLOAD) - 1}/{len(PAYLOAD)}")
        handler.send_header("Content-Length", str(len(rest)))
    _name(handler, etag, modified)
    handler.end_headers()
    handler.wfile.write(rest[:after])


def _continue(
    handler: BaseHTTPRequestHandler,
    start: int,
    *,
    body: bytes = PAYLOAD,
    etag: str | None = ETAG,
    modified: str | None = None,
) -> None:
    rest = body[start:]
    handler.send_response(206)
    _name(handler, etag, modified)
    handler.send_header("Content-Range", f"bytes {start}-{len(PAYLOAD) - 1}/{len(PAYLOAD)}")
    handler.send_header("Content-Length", str(len(rest)))
    handler.end_headers()
    handler.wfile.write(rest)


@contextmanager
def serving(respond: Respond) -> Iterator[Host]:
    """Serve `/file`; `respond(handler, start, request_number)` writes each answer."""
    host = Host(url="")
    count = 0

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            nonlocal count
            header = self.headers.get("Range")
            host.ranges.append(header)
            host.conditions.append(self.headers.get("If-Range"))
            start = int(header.removeprefix("bytes=").removesuffix("-")) if header else 0
            count += 1
            respond(self, start, count)

        def log_message(self, format: str, *args: object) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    host.url = f"http://127.0.0.1:{server.server_port}/file"
    thread = threading.Thread(target=server.serve_forever, args=(0.01,), daemon=True)
    thread.start()
    try:
        yield host
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def _variant(url: str, payload: bytes = PAYLOAD) -> Variant:
    return Variant(
        bytes=len(payload),
        sha256=hashlib.sha256(payload).hexdigest(),
        url=url,
        path=None,
        reported_records=None,
        reported_by=None,
    )


def _fetch(
    host: Host, downloads: Path, variant: Variant | None = None
) -> tuple[Path, list[str], list[float]]:
    messages: list[str] = []
    sleeps: list[float] = []
    path = fetch_pinned(
        variant or _variant(host.url),
        downloads,
        "test file",
        opener=host.opener(),
        sleep=sleeps.append,
        waits=(1.0, 2.0, 3.0),
        log=messages.append,
    )
    return path, messages, sleeps


def _leftovers(downloads: Path) -> list[str]:
    return sorted(str(p.relative_to(downloads)) for p in downloads.rglob("*") if p.is_file())


def test_a_cut_download_continues_where_it_stopped_and_keeps_the_right_file(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        _cut(handler, start, after=1_000_000) if number == 1 else _continue(handler, start)

    with serving(respond) as host:
        path, messages, sleeps = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD
    assert path.name == hashlib.sha256(PAYLOAD).hexdigest()
    assert host.ranges == [None, "bytes=1000000-"]
    assert sleeps == [1.0]
    assert f"stopped after 1000000 of {len(PAYLOAD)} bytes" in messages[0]
    assert _leftovers(tmp_path) == [path.name]


def test_a_host_that_ignores_range_is_asked_again_from_zero(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        _cut(handler, start, after=500_000) if number == 1 else _whole(handler)

    with serving(respond) as host:
        path, messages, _ = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD
    assert host.ranges == [None, "bytes=500000-"]
    assert any("did not continue from byte 500000; starting again" in m for m in messages)
    assert _leftovers(tmp_path) == [path.name]


def test_a_refused_continuation_starts_again_from_zero(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        if number == 1:
            _cut(handler, start, after=700_000)
        elif start > 0:
            handler.send_response(416)
            handler.send_header("Content-Length", "0")
            handler.end_headers()
        else:
            _whole(handler)

    with serving(respond) as host:
        path, messages, _ = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD
    assert host.ranges == [None, "bytes=700000-", None]
    assert "answered 416" in messages[1]


def test_a_cut_that_outlasts_the_attempts_says_so_and_keeps_nothing(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        _cut(handler, start, after=1000)

    with serving(respond) as host, pytest.raises(IncompleteDownloadError) as caught:
        _fetch(host, tmp_path)
    message = str(caught.value)
    assert f"stopped after 4000 of {len(PAYLOAD)} bytes" in message
    assert "3 attempts to continue did not finish it" in message
    assert "upstream has changed" not in message
    assert len(host.ranges) == 4
    assert _leftovers(tmp_path) == []


def test_a_whole_file_with_other_bytes_says_upstream_has_changed(tmp_path: Path) -> None:
    changed = PAYLOAD[:-1] + b"\x00"
    with (
        serving(lambda h, s, n: _whole(h, body=changed)) as host,
        pytest.raises(UpstreamChangedError) as caught,
    ):
        _fetch(host, tmp_path)
    message = str(caught.value)
    assert "served the whole file, but its SHA-256 is" in message
    assert hashlib.sha256(changed).hexdigest() in message
    assert hashlib.sha256(PAYLOAD).hexdigest() in message
    assert message.endswith("upstream has changed; nothing was kept.")
    assert "stopped after" not in message
    assert _leftovers(tmp_path) == []


def test_a_whole_file_of_another_size_says_upstream_has_changed(tmp_path: Path) -> None:
    with (
        serving(lambda h, s, n: _whole(h, body=PAYLOAD + b"more")) as host,
        pytest.raises(UpstreamChangedError) as caught,
    ):
        _fetch(host, tmp_path)
    assert f"it is {len(PAYLOAD) + 4} bytes" in str(caught.value)
    assert f"the lock names {len(PAYLOAD)} bytes" in str(caught.value)
    assert _leftovers(tmp_path) == []


def test_a_host_that_sends_no_content_length_is_judged_by_the_lock(tmp_path: Path) -> None:
    with serving(lambda h, s, n: _whole(h, announce=False)) as host:
        path, _, sleeps = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD
    assert sleeps == []


def test_no_content_length_and_too_few_bytes_is_found_by_the_locks_size(tmp_path: Path) -> None:
    short = PAYLOAD[:2_000_000]
    with (
        serving(lambda h, s, n: _whole(h, announce=False, body=short)) as host,
        pytest.raises(IncompleteDownloadError) as caught,
    ):
        _fetch(host, tmp_path)
    message = str(caught.value)
    assert f"ended after 2000000 of the {len(PAYLOAD)} bytes the lock names" in message
    assert "sent no Content-Length" in message
    assert "found by the lock's size" in message
    assert _leftovers(tmp_path) == []


def test_no_content_length_and_the_right_size_with_other_bytes_is_a_change(tmp_path: Path) -> None:
    changed = PAYLOAD[:-1] + b"\x00"
    with (
        serving(lambda h, s, n: _whole(h, announce=False, body=changed)) as host,
        pytest.raises(UpstreamChangedError, match="its SHA-256 is"),
    ):
        _fetch(host, tmp_path)
    assert _leftovers(tmp_path) == []


def test_a_refusal_on_the_first_request_is_raised_as_it_came(tmp_path: Path) -> None:
    def refuse(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        handler.send_response(503)
        handler.send_header("Content-Length", "0")
        handler.end_headers()

    with serving(refuse) as host, pytest.raises(urllib.error.HTTPError) as caught:
        _fetch(host, tmp_path)
    assert caught.value.code == 503
    assert len(host.ranges) == 1
    assert _leftovers(tmp_path) == []


def test_a_file_already_cached_is_not_fetched(tmp_path: Path) -> None:
    (tmp_path / hashlib.sha256(PAYLOAD).hexdigest()).write_bytes(PAYLOAD)
    with serving(lambda h, s, n: _whole(h)) as host:
        path, _, _ = _fetch(host, tmp_path)
    assert host.ranges == []
    assert path.read_bytes() == PAYLOAD


def test_fetch_unpinned_reports_what_the_host_announced(tmp_path: Path) -> None:
    with serving(lambda h, s, n: _whole(h)) as host:
        fetched = fetch_unpinned(host.url, tmp_path / "out", opener=host.opener())
    assert fetched.bytes == fetched.expected_bytes == len(PAYLOAD)
    assert fetched.sha256 == hashlib.sha256(PAYLOAD).hexdigest()


# A host's new file: the same size, so that only its name and its bytes tell it apart.
NEWER = hashlib.sha256(b"newer").digest() * (len(PAYLOAD) // 32)


def test_a_continuation_names_the_file_it_began(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        _cut(handler, start, after=9000) if number == 1 else _continue(handler, start)

    with serving(respond) as host:
        _fetch(host, tmp_path)
    assert host.conditions == [None, ETAG]


@pytest.mark.parametrize("etag", [None, 'W/"weak"'])
def test_without_a_strong_etag_the_date_names_the_file(tmp_path: Path, etag: str | None) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        if number == 1:
            _cut(handler, start, after=9000, etag=etag, modified=MODIFIED)
        else:
            _continue(handler, start, etag=etag, modified=MODIFIED)

    with serving(respond) as host:
        path, _, _ = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD
    assert host.conditions == [None, MODIFIED]


def test_a_host_that_never_named_its_file_is_asked_for_all_of_it_again(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        if number == 1:
            _cut(handler, start, after=9000, etag=None)
        else:
            _whole(handler, etag=None)

    with serving(respond) as host:
        path, messages, _ = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD
    assert host.ranges == [None, None]
    assert "continuing from byte 0" in messages[0]


def test_a_file_that_changed_at_the_host_is_started_again_not_spliced(tmp_path: Path) -> None:
    """As a host that honours `If-Range` answers: 200 and the whole new file."""

    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        _cut(handler, start, after=9000) if number == 1 else _whole(
            handler, body=NEWER, etag='"newer"'
        )

    messages: list[str] = []
    with serving(respond) as host:
        fetched = fetch_unpinned(
            host.url,
            tmp_path / "out",
            opener=host.opener(),
            sleep=lambda _: None,
            log=messages.append,
        )
    assert fetched.path.read_bytes() == NEWER
    assert fetched.sha256 == hashlib.sha256(NEWER).hexdigest()
    assert fetched.headers["etag"] == '"newer"'
    assert any("the host's file has changed since the download began" in m for m in messages)


def test_a_host_that_ignores_if_range_cannot_splice_two_files(tmp_path: Path) -> None:
    """It answers 206 with the rest of its new file, whose `ETag` gives it away."""

    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        if number == 1:
            _cut(handler, start, after=9000)
        elif start > 0:
            _continue(handler, start, body=NEWER, etag='"newer"')
        else:
            _whole(handler, body=NEWER, etag='"newer"')

    with serving(respond) as host:
        fetched = fetch_unpinned(
            host.url,
            tmp_path / "out",
            opener=host.opener(),
            sleep=lambda _: None,
            log=lambda _: None,
        )
    assert fetched.path.read_bytes() == NEWER
    assert host.ranges == [None, "bytes=9000-", None]


def test_an_answer_from_another_offset_is_not_taken_for_the_start(tmp_path: Path) -> None:
    def respond(handler: BaseHTTPRequestHandler, start: int, number: int) -> None:
        if number == 1:
            _cut(handler, start, after=9000)
        elif start > 0:
            _continue(handler, start + 1)
        else:
            _whole(handler)

    with serving(respond) as host:
        path, _, _ = _fetch(host, tmp_path)
    assert path.read_bytes() == PAYLOAD


class _FullDisk:
    """A file on a disk that fills up after the first megabyte."""

    def __init__(self, inner: IO[bytes]) -> None:
        self._inner = inner

    def __enter__(self) -> _FullDisk:
        return self

    def __exit__(self, *_: object) -> None:
        self._inner.close()

    def write(self, data: bytes) -> int:
        if self._inner.tell() + len(data) > 1 << 20:
            raise OSError(errno.ENOSPC, "No space left on device")
        return self._inner.write(data)


def test_a_full_disk_is_reported_as_one_and_not_tried_again(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    real_open = Path.open

    def open_on_a_full_disk(self: Path, mode: str = "r") -> IO[bytes] | _FullDisk:
        opened: IO[bytes] = real_open(self, mode)
        return _FullDisk(opened) if self.name.endswith(".partial") else opened

    monkeypatch.setattr(Path, "open", open_on_a_full_disk)
    with serving(lambda h, s, n: _whole(h)) as host, pytest.raises(StorageError) as caught:
        _fetch(host, tmp_path)
    assert "could not write" in str(caught.value)
    assert "No space left on device" in str(caught.value)
    assert "connection" not in str(caught.value)
    assert len(host.ranges) == 1
    assert _leftovers(tmp_path) == []
    # The workflow answers an OSError by downloading from the mirror; this must not be one.
    assert not isinstance(caught.value, OSError)
