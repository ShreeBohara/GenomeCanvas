# Work order: a download that stops early says so, resumes and falls back

**The Forge, a small step beside the interface phase.** On 19 December the Linux full build (`.github/workflows/forge-full.yml`, run 50540294431 on `92a6613`) failed in "Fetch and verify the pinned AlphaFold archive". After 31 minutes the connection to EBI closed at 2,049,775,726 of the archive's 5,177,506,304 bytes. When a connection closes before `Content-Length` is reached, Python's `http.client` returns end of file from `read(amt)` instead of raising. So `fetch_unpinned` returned a short file, and `fetch_pinned` raised "… served 2049775726 bytes with SHA-256 …, but the lock names 5177506304 bytes … Upstream has changed; nothing was kept." Upstream had not changed: the same evening a `HEAD` request reported `Content-Length: 5177506304`, `Last-Modified: Sun, 24 Aug 2025 10:51:42 GMT` and `Accept-Ranges: bytes`. The workflow falls back to a pinned mirror only on `URLError`, so it never tried the mirror. On 3 December the same step failed with "Connection refused", which is why that fallback exists.

## Goal

A download that stops early is reported as one and continues from where it stopped. If the first host cannot give the locked bytes, the build tries the mirror. "Upstream has changed" is said only when a host served the whole file and its bytes differ from the lock.

## Read first

1. `AGENTS.md`, especially data honesty, "functions that touch the network or disk are separate from functions that compute" and "unit tests never touch the network".
2. `forge/src/forge/pipeline/fetch.py`, the only module that opens a connection, then `lock.py` and the callers: `cli_build.py`, `structures/supplement.py` and `cli_lock.py`, which uses `fetch_unpinned` to refresh the lock.
3. `.github/workflows/forge-full.yml`: the fetch step and its fallback.
4. `forge/downloads.lock.json`, and the Forge section of `docs/commands.md`.

## Decisions already taken

- **The lock is the only judge.** A file is kept only if its size and SHA-256 are the ones the lock names, whichever host served it.
- **No release changes.** The lock's URL for the archive stays `latest/` for now, because it is written into the release manifest (`sources.alphafold-db.inputs.alphafold_human_structures.url`) and changing it changes the release's bytes. EBI serves the same file under `alphafold/v6/`; a later data refresh can move to it.
- **The standard library only.** No new dependency.

## What is open, for you to decide with evidence

- **How to continue.** For example an HTTP `Range` request from the bytes already written, hashing on as it appends. How many attempts, after what wait, and what to do when a host ignores `Range` (it answers 200 with the whole file: start again from zero) or answers 416.
- **A host that sends no `Content-Length`.** A short read can then only be found by the lock's size and hash; the message must say which of the two it was.
- **Where the fallback lives and when it fires.** It can stay in the workflow or move into the Forge. It should fire after the first host refuses, and after the attempts to finish a cut run out. Decide whether it also fires when the first host serves a whole file whose bytes differ: the mirror holds the locked file, so the build can still be honest, but it must then say loudly, as a warning annotation, that the first host has changed, so that the lead refreshes the lock on purpose. If the mirror's address moves into the Forge, it must not reach the release.

## What to build

A. In `fetch.py`: compare the bytes received with `Content-Length`; continue a cut download within a bounded number of attempts; when it cannot finish, raise an error of its own that names the bytes received and expected. Keep nothing that does not match the lock, and leave no partial file behind except one that is being resumed.

B. Messages that say what happened: "stopped after N of M bytes" for a cut, and "served the whole file, but its SHA-256 is … where the lock names …: upstream has changed" for a real change.

C. The workflow's fetch step falls back to the mirror on a cut as well as on a refusal, and says which host the kept file came from.

D. Unit tests that never leave the machine: a fake response, or a server on 127.0.0.1 that the test starts and stops. Cover a cut that resumes and keeps the right file; a host that ignores `Range`; a cut that outlasts the attempts, which raises the new error and keeps nothing; a whole file with the wrong bytes, which says upstream has changed; and a response with no `Content-Length`.

## Constraints

- **Data.** `cp -cR <main checkout>/build ./build` gives you the caches as an instant APFS clone. Never write into the main checkout or its `build/` folder.
- **Ports.** Set the `GC_DEV_PORT` and `GC_PREVIEW_PORT` your starting prompt gives you before `check:all`.
- **No large downloads.** Do not download the archive or any other large file. The full build must still run from the cache without the network.

## Not in scope

The lock's URLs, any release file, other sources' download settings beyond the code they share with this one, and the interface.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0 with your ports set.
2. The unit tests above pass. Three mutations each fail them and are restored: resuming removed, the `Content-Length` comparison removed, and the two messages swapped.
3. A demonstration against a local server that closes the connection partway: the command, the log of the resume, and the kept file's SHA-256.
4. `corepack pnpm forge:full` runs from the cache without the network, and `python3 tools/check_release_bytes.py full` and `python3 tools/check_release_bytes.py sample` pass without re-recording.
5. The workflow's YAML parses. Its diff is in the report, with what each branch of the fallback does.
6. The tree is clean and the commits are small.

## How to work

Decide and document; do not stop to ask. Commit on your own branch in your own worktree and do not push; the lead verifies your work, merges it into `v2` and pushes. That push changes the workflow, so it runs the Linux full build, which is the real test.

## Report

Write `docs/build/reports/forge-fetch-short-read.md` in the format of the earlier reports, with a section on what was learned, commit it, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
