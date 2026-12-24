# 12. Derived results that cannot be reproduced bit for bit are pinned

Status: Accepted, 2026-11-25 (step 2D)

## Context

Step 2A made the Forge's build byte-identical on macOS and on GitHub's Linux
runner: same inputs, same bytes, checked by hash. Step 2D adds results that no
two machines compute identically:

- **The layout.** t-SNE and UMAP are stochastic, multi-threaded and built on
  floating-point libraries (BLAS, OpenMP reductions, numba) whose last bits
  differ between processors and operating systems, even with a fixed seed.
- **The projection behind the compact vectors.** A singular value decomposition
  from Apple's Accelerate and from OpenBLAS agree to about 1e-12, not exactly,
  and an eigenvector's sign is arbitrary.
- **The groups**, which come from a graph built on floating-point similarities.
- **The quality measurements** (neighbour recall, trustworthiness, function
  transfer), which use the same libraries.

Computing any of these inside the build would make the release differ between
the owner's laptop and the runner, and the reproducibility check would stop
meaning anything.

## Decision

A result that cannot be reproduced bit for bit across machines is a **pinned
derived artifact**, treated like a download:

1. It is computed once, by an explicit command (`python -m forge derive
   projection|map`), never by a build. The heavy libraries it needs live in an
   optional dependency group (`uv sync --group analysis`) that the build and CI
   do not install.
2. The result is committed under `forge/derived/` and pinned in
   `forge/derived.lock.json` by size and SHA-256, with its **provenance**: the
   command, the method and parameters, the seed, library versions, the platform
   it ran on, the downloads it was computed from (by their pinned SHA-256), and
   what was measured while making it.
3. A build reads the pinned bytes and verifies them. It **refuses** a derived
   artifact whose bytes differ from the lock, whose recorded inputs are not the
   downloads the lock pins now, or whose rows were computed from other vectors
   than the ones this build reads (each layout row carries the SHA-256 of its
   protein's embedding).
4. What a build does with a pinned artifact is exact: the projection is stored as
   integers and applied with integer arithmetic to the embeddings converted
   exactly to integers; enrichment p-values use Python's whole numbers and one
   correctly rounded division instead of a log-gamma function. So the release
   stays byte-identical everywhere.
5. Measurements a release reports are part of the provenance and copied into its
   manifest. Where a measurement describes bytes the build writes (the compact
   vectors' recall), the provenance records those bytes' SHA-256 and a check
   fails if the build writes anything else.
6. The sample profile's variant of a derived artifact is cut from the full one
   (the layout's rows for the sample proteins), so the sample shows the real
   map's positions and is verified by the same per-row rule.

## Alternatives rejected

- **Compute in the build with a fixed seed.** Same machine, same bytes; another
  machine, different bytes. Tried in effect by step 2A's rule: the full build
  would stop being comparable across machines.
- **Compute in the build and compare with a tolerance.** A release is a set of
  files named by hash. A tolerance would mean two "identical" releases with
  different names, and nothing a reader could check.
- **Round the result to a coarse grid.** Points near a rounding boundary still
  differ, just less often; it hides the problem rather than removing it.
- **Store only the method and recompute on demand.** The map a reader sees
  would change with the machine that served it.

## Consequences

- Updating the map is a deliberate act with a reviewable diff: rerun `derive`,
  commit the new artifact and lock entry, and the next release changes.
- When UniProt publishes a new release, the full build stops until the derived
  artifacts are recomputed, because their recorded inputs no longer match the
  lock. That is the point: a layout of last quarter's embeddings is not this
  quarter's layout.
- About 1.6 MB is committed for the full map (1.07 MB, mostly each row's 64-digit vector hash) and the projection (0.52 MB); the sample
  variants are a few kilobytes.
- Anyone can recompute an artifact with the command in its provenance and
  compare: the method is reproducible in distribution, not in bits, and the
  provenance says so.
