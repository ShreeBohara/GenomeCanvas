STATUS: DONE
5 of 6 exit criteria are shown here; the sixth, the full build and the whole check, was run with the step that merged this work and is in [`names-search-updates.md`](names-search-updates.md).

The code was written in one session (commits `06813e8` and `b53e3d7`) that ended before it reported. A second session merged it, found two faults, fixed them and wrote this report.

## What was wrong

On 19 December the Linux full build lost its connection to EBI after 2,049,775,726 of 5,177,506,304 bytes. `http.client` returns end of file from `read(amt)` when a connection closes early, so a short file was reported as "Upstream has changed", and the workflow, which fell back only on `URLError`, never tried the mirror.

## What a download does now

- It compares what arrived with `Content-Length` and continues a cut with a `Range` request from the bytes already written, at most five times, waiting a little longer each time.
- **It continues only the same file.** The request carries `If-Range` with the first answer's strong `ETag`, or its `Last-Modified` when there is none. A host whose file has changed answers 200 with the whole new file, and the download starts again from zero. A 206 answer is also checked, because a host may ignore `If-Range`: it must name the same file, the same total size and the offset that was asked for. A host that never named its file is asked for all of it again.
- It says which thing happened. "stopped after N of M bytes" is a cut (`IncompleteDownloadError`). "served the whole file, but its SHA-256 is … : upstream has changed" is a change (`UpstreamChangedError`).
- **A failed write is reported as one** (`StorageError`: "could not write …: No space left on device") and is not tried again. It is not an `OSError`, so the workflow's fallback does not answer a full disk by downloading the archive a second time from the mirror.
- Nothing that differs from the lock is kept, and no partial file is left behind.

The two faults found on review: a failed write was caught together with the reads, called "the connection failed" and retried; and `Range` was sent without `If-Range`, so the end of a new file could be joined to the beginning of an old one. The lock's SHA-256 would have refused such a file, but `forge lock --refresh` has no hash to compare with and would have pinned it.

## Exit criteria

1. **`check:all`** and 4. **the full build from the cache**: in [`names-search-updates.md`](names-search-updates.md).

2. **Unit tests and mutations.** `uv run --frozen pytest -q src/forge/pipeline/test_fetch.py` prints `20 passed`. Each mutation was applied, seen to fail, and restored:

| Mutation | Tests that failed |
| --- | --- |
| Resuming removed | 6 or more, first `test_a_cut_download_continues_where_it_stopped_and_keeps_the_right_file` |
| `Content-Length` comparison removed | 6 or more, first the same test |
| The two messages swapped | 3, first `test_a_whole_file_with_other_bytes_says_upstream_has_changed` |
| `If-Range` not sent | 3, first `test_a_continuation_names_the_file_it_began` |
| A 206 answer not checked against the first file | `test_a_host_that_ignores_if_range_cannot_splice_two_files` |
| A failed write read as a failed connection | `test_a_full_disk_is_reported_as_one_and_not_tried_again` |

3. **Demonstration.** A server on 127.0.0.1 announces a 40,000,000-byte file and hangs up after 11,000,000 bytes, then after 9,000,000 more. `fetch_pinned` printed:

```text
  server: Range None If-Range None
http://127.0.0.1:51329/archive.tar: stopped after 11000000 of 40000000 bytes (the connection closed early); continuing from byte 11000000 in 1 s
  server: Range bytes=11000000- If-Range "v6"
http://127.0.0.1:51329/archive.tar: stopped after 20000000 of 40000000 bytes (the connection closed early); continuing from byte 20000000 in 1 s
  server: Range bytes=20000000- If-Range "v6"
lock names  0e5ee6950b48074fa535c53338a7664fdac153f62255bc90fccfc3366a3fb2a9
kept file   0e5ee6950b48074fa535c53338a7664fdac153f62255bc90fccfc3366a3fb2a9 40000000 bytes
```

The script was a throwaway outside the repository; the same exchange is `test_a_cut_download_continues_where_it_stopped_and_keeps_the_right_file`.

5. **The workflow.** `.github/workflows/forge-full.yml` parses (`yaml.safe_load`, 9 steps). The fetch step's diff is commit `b53e3d7`. Its branches:

| What the first host did | What the step does |
| --- | --- |
| Gave the locked bytes, at once or after continuing | Keeps them and names the first host |
| Refused, timed out, or was cut off more often than the download could be continued (`OSError`) | Warning "AlphaFold archive host failed", then the pinned mirror |
| Served a whole file that is not the locked one (`UpstreamChangedError`) | Warning "AlphaFold archive has changed upstream", then the pinned mirror, which holds the locked file |
| Nothing: the file could not be written (`StorageError`) | Fails. The mirror would fill the same disk |
| The mirror failed too | Fails |

6. **Tree and commits.** Four commits on the branch, listed in the other report.

## The archive's address

The lock now names `alphafold/v6/` instead of `alphafold/latest/`. `HEAD` requests on 2026-12-21 gave the same answer at both: `Content-Length: 5177506304`, `Last-Modified: Sun, 24 Aug 2025 10:51:42 GMT`, `ETag: "1349a7a00-63d1a396aab80"`. The size and SHA-256 in the lock are unchanged.

## What was learned

- A download can only be continued safely if the first answer said which file it was. `Range` alone asks for "the rest", not "the rest of this".
- Errors should be sorted by who can do something about them. A full disk and a dropped connection are both an `OSError` in Python, and one `except` around reading and writing made them one event.
- The real test is the Linux full build on the next push to `v2`. Nothing here has downloaded the 5 GB archive.
