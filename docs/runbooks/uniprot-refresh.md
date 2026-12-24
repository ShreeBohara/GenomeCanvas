# Bring in a new UniProt release

For the lead, on the machine that holds the full build. UniProt publishes about
every eight weeks. This page takes the atlas from one release to the next with
no edit by hand: pin the new files, compute the three results that depend on
them, build both editions, look, record. Until you record, nothing a reader sees
has changed.

Set aside three hours and have at least 12 GB of disk free (`df -h`) before each
full build. The commands run from `forge/` unless
a step says otherwise.

## Before you start

- **The licence check.** Every build, the sample included, reads
  `sources.yaml` and stops when a verified source's licence was last checked
  more than 180 days ago (`MAX_CHECK_AGE_DAYS` in `forge/src/forge/ledger.py`).
  UniProt and HGNC were checked on 25 November 2026, so **from 25 May 2027 every
  build stops** with "licence last checked 181 days ago". This is on purpose. See
  whether you are close:

  ```sh
  uv run --frozen python -m forge.ledger check
  ```

  When it is due, open each source's `licence_url`, read it, correct `licence`
  and `attribution` if they changed, and write today's date in `checked`. Do it
  for real: the check exists because a licence can change. AlphaFold DB's own
  180 days end on 31 May 2027. A new date changes the ledger that is part of
  both editions, so build and record them again.

- **Start from a clean checkout** whose inventories pass:
  `python3 ../tools/check_release_bytes.py full`.
- **Install the analysis group**, needed only here:
  `uv sync --frozen --group analysis`.
- **Check that Python can verify a certificate.** Steps 1, 2 and 5 talk to the
  network. Python from python.org on macOS comes without root certificates, and
  then each of them stops with `CERTIFICATE_VERIFY_FAILED` and pins nothing. This
  prints 0 when that is the case:

  ```sh
  uv run --frozen python -c "import ssl; print(ssl.create_default_context().cert_store_stats()['x509_ca'])"
  ```

  Point it at the system's own list for those steps, which keeps verification on:
  `export SSL_CERT_FILE=/etc/ssl/cert.pem`.

## The commands

| # | Command | Time | Downloads |
|---|---|---|---|
| 1 | `uv run --frozen python -m forge lock refresh uniprot` | the download | about 230 MB, only when the release changed |
| 2 | `uv run --frozen python -m forge lock refresh hgnc` | the download | about 17 MB, only when HGNC has a newer month |
| 3 | `uv run --frozen --group analysis python -m forge derive projection` | 20 min | nothing |
| 4 | `uv run --frozen --group analysis python -m forge derive map` | 1 h 51 min | nothing |
| 5 | `uv run --frozen --group analysis python -m forge derive supplement` | 1 to 5 min | one small file for each protein AlphaFold DB has and its human archive lacks, if it is not held yet |
| 6 | `corepack pnpm forge:full` | 10 min | the 5.2 GB AlphaFold archive, once, if the cache lacks it |
| 7 | `uv run --frozen python -m forge sample cut` | 2 min | nothing |
| 8 | `corepack pnpm forge:sample` | 14 s | nothing |

The times are from the rehearsal, on a machine that other work kept very busy (a
load of 70 to 350 on this Mac), so expect less. Steps 3 to 8 took 2 hours 25
minutes together. Most of it is step 4, which computes six layouts to choose one.

What each one does:

1. **Pin UniProt's files.** Asks UniProt's site and its API which release they
   have and stops if the two differ. Downloads the entries, the annotation
   scores, the embeddings, the proteome and the keyword list, and writes their
   sizes, hashes and release into `downloads.lock.json`. When nothing changed it
   says so and downloads nothing. If UniProt publishes during the download, it
   pins nothing and says to run it again.
2. **Pin HGNC's newest month.** Optional, but the names settle best when both
   sources are of about the same date.
3. **The projection** that makes the browser's compact vectors, from the new
   embeddings.
4. **The map**: every position and group. Positions move between releases, even
   for proteins that did not change.
5. **The structure supplement**: the models of reviewed proteins that the human
   archive lacks. It keeps the models it holds, drops those of proteins that
   left UniProt, and asks AlphaFold DB for the rest. It prints which it could
   not get.
6. **The full edition.** Refuses to start while 3, 4 or 5 is out of date, and
   names the command to run.
7. **The sample files**, cut from the new downloads and results for the same 200
   proteins. If one of them left UniProt it says so and changes nothing. Then
   run `uv run --frozen python -m forge sample select --release ../build/tables/full`
   and step 7 again.
8. **The sample edition**, built without the network.

## When a build stops

- **"the lock says X, but … says it is from Y".** A pinned file is of another
  release than the lock names. The version a reader sees is taken from the lock
  and checked against the date and version inside the files, so this never
  reaches a reader. Run step 1 again.
- **"… was computed from …, but the lock pins …; run: python -m forge derive …".**
  A pinned result is older than the files. Run the commands it names, which are
  steps 3, 4 and 5.
- **A failed check.** The last good tables and atlas release stay as they were.
  The report of what failed is in `build/tables/full-failed/`, and the next good
  build removes that folder. A check that fails on new data has usually found
  something new in the data. Look at the examples it prints before touching the
  check.
- **To give up**, put the pinned files back with
  `git checkout -- downloads.lock.json derived.lock.json derived snapshots`.
  The old downloads are still in the cache.

## What to look at before recording

Compare with the edition that is live. `python3 ../tools/check_release_bytes.py full`
now lists every file that differs, which should be nearly all of them.

1. **The build's checks:** none failed. Read the numbers in them: how many
   proteins, how many embedded, how many without a vector and why.
2. **The counts:** reviewed proteins and placed proteins, against UniProt's
   release notes. A drop of more than a few dozen needs a reason.
3. **The recall** printed by steps 3 and 4, against the numbers in
   `derived.lock.json` before the update. The app shows it to readers.
4. **The names of the groups.** Groups are computed again, so names come, go and
   move. The check "groups: names stand among their own proteins" gives the
   fewest own proteins around any name.
5. **The supplement:** the proteins it printed as not offered.
6. **The map**, by eye, at 1440 × 900 and 375 × 812 in both themes:
   `corepack pnpm dev:full`, then the capture command in
   [`docs/commands.md`](../commands.md).
7. **Search:** HER2, PD-L1, p53 and OCT4 still come first.
8. **The walkthrough.** Both steps, p53 and titin, read the right evidence in
   each new edition, and what they say is still true of it.

## Record it

From the repository root:

```sh
python3 tools/check_release_bytes.py full --record
python3 tools/check_release_bytes.py sample --record
```

Then append both new manifest digests to `REVIEWED_EDITIONS` in
`apps/web/src/trail.ts`. Append only: the old lines keep cited links working.
Correct the release numbers in `forge/snapshots/README.md` and the count of
placed proteins in `apps/web/e2e-full/full.spec.ts`, which is typed there on
purpose: a change in it should be noticed. Run
`corepack pnpm check:all` and `corepack pnpm e2e:full`, and commit the locks,
`forge/derived/`, `forge/snapshots/`, both inventories and `trail.ts` together.
Pushing that commit to `v2` starts the Linux full build, which must write the
same bytes.

## Rehearsal

This was rehearsed on 21 December 2026 in a copy of the repository, from a lock
that named changed UniProt files: five entries fewer, one sequence altered, and
stated to be release 2026_05. Steps 3 to 8 ended in two complete editions, and
the Forge's own tests pass on the new data. It took three attempts, and each
stop is now fixed or described above: step 3 needed a table it had not declared,
step 5 had no root certificates, and three tests held only for today's data.
Two builds that were made to stop left every table and release file as it was.

Not rehearsed: steps 1 and 2, because UniProt had no newer release to download,
and the browser tests on the new sample. Those may hold numbers typed from
today's sample; read each failure before changing one. The commands' output is in
[the step's report](../build/reports/names-search-updates.md).
