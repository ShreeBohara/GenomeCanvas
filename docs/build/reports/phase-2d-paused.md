STATUS: PAUSED
Exit criteria: not assessed; paused at the orchestrator's request, about three quarters through.
Commits: 2da478e..ba57b4d on v2 (15 commits), then this file's commit. **Nothing pushed**: `corepack pnpm check:all` has not been run on a fresh clone of any of these tips.

## What is done (committed)

| Commit | What |
|---|---|
| 2da478e | Pipeline frame: `forge/src/forge/pipeline/derived.py` (the derived-artifact lock: parse, verify bytes, refuse stale inputs), `Stage.derived`, runner and manifest support; column types `float32`, `float64`, `binary` |
| cb9e805 | Decision record 12, `docs/adr/0012-pinned-derived-artifacts.md` |
| 520c84c | `numpy==2.5.5`, `h5py==3.16.0` in the build; optional group `analysis` (`umap-learn==0.6.0`, `scikit-learn==1.9.1`, `networkx==3.7`); mypy skips those modules whether installed or not |
| ef032b9 | `atlas/embeddings.py` (read HDF5, exact integers = float16 × 2^24, coverage with reasons), `atlas/projection.py` (int16 projection, integer quantisation), `atlas/vectors.py` and `docs/formats/vectors-q8-v0.md` |
| a4d4377 | `atlas/keyword_list.py` (keywlist.txt parser), `atlas/classes.py` (colour rule) |
| d40f2d7 | `atlas/enrichment.py` (exact hypergeometric tail, Benjamini–Hochberg), `atlas/terms.py`, `atlas/groups.py`, `atlas/families.py` |
| 7d5ffd5 | `atlas/tables.py`, `atlas/stage.py` (five stages, 14 checks), registered in `stages.py` |
| 6573c59 | Points version 1 (NaN for no position) in `points.py`; `atlas/release.py`; `--atlas-out` in `cli_build.py`; `docs/formats/points-v1.md`, `docs/formats/atlas-release-v1.md` |
| 30a2aec | `derive.py` (`python -m forge derive projection|map`), `evaluation.py` (recall, trustworthiness/continuity, F-max), `--atlas-out` and `derive` in `__main__.py` |
| eea9afe | `lock refresh uniprot` also re-pins the three new UniProt files |
| c6e97f5 | Lock entries for the three downloads; sample snapshots (`snapshots/uniprot_embeddings.sample.h5`, `uniprot_proteome_UP000005640.sample.fasta.gz`, `uniprot_keywlist.sample.txt.gz`); `sample cut` extended |
| a33ef32 | Centred-PCA recall quoted as the pinned 0.8459 |
| b35d43b | Data dictionary regenerated (seven new tables, colour-rule section) |
| 80d3f7a | Ledger note, `docs/licensing.md`, README, `CLAUDE.md` Commands |
| ba57b4d | CI and `check:py` build `atlas-sample`; full workflow builds and keeps `atlas-full`, and runs when `derived.lock.json` changes |

## Uncommitted or untracked, and why

| Path | What it is | State |
|---|---|---|
| `forge/derived/projection.npy` | The pinned 1,024 × 256 int16 projection, SHA-256 `fed5e2f5277625bb…` | **Final.** Commit as is |
| `forge/derived/similarity-map.full.parquet` | The pinned map, first version: t-SNE perplexity 50, Louvain resolution 1.0 (43 groups), SHA-256 `f44980aa33f3c2ca…` | **To be replaced** (groups too coarse, see below) |
| `forge/derived/similarity-map.sample.parquet` | Its 195 sample rows, SHA-256 `3c45b08dee31fcf5…` | Replaced by `sample cut` after the re-derivation |
| `forge/derived.lock.json` | Pins all three with provenance | Projection entry final. The map entry describes the first version accurately but was written by older `derive.py` code (no resolution comparison), so the committed `derive.py` would not reproduce it. Timing (`seconds`) fields were removed by hand from it; the committed code no longer writes them |
| `forge/src/forge/atlas/test_atlas_build.py` | Atlas build tests: byte-identical rebuild, manifest, NaN rows equal unplaced rows equal absent vectors, the three long proteins unplaced, and the three refusals (changed embedding re-pinned, pinned row for another vector, stale recorded input) | Complete; passes against the files on disk. Uncommitted only because it needs the derived files |
| `forge/src/forge/test_build.py` | Mutation helper copies `derived/` and `derived.lock.json`; check count threshold 55 | Complete; same reason |
| `docs/data/reading-the-map.md` | The visitor page | Draft; check its figures (t-SNE, "about half" of ten neighbours kept, 105 unplaced) against the final map |

With these files present, `uv run pytest` in `forge/` passed 245 tests, and the sample and full builds passed all 57 checks (before the BH check was made stricter, which is committed in 7d5ffd5 and was not rerun on the full build).

## What was running

`python -m forge derive map` with the new resolution comparison, started about 14:40 and **interrupted** at the pause, three of six layouts done. It writes only at the end, so **nothing it computed is on disk**; `forge/derived/` is unchanged since 14:10. It takes about 16 minutes on this machine when the CPUs are shared.

Other outputs on disk, all ignored by git and safe to delete or keep: `build/tables/full/` and `build/release/atlas-full/` (a full build against the first map), `build/tables/sample/`, `build/release/atlas-sample/`; downloads in `build/forge-cache/downloads/` under their SHA-256 (`4fc90266…` embeddings, `9ff6719e…` proteome FASTA, `f8632e2f…` keywlist).

## Decisions and measurements so far

**Downloads** (UniProt 2026_04, CC BY 4.0; 58.1 MB in this step):
- `embeddings/UP000005640_9606/per-protein.h5`, 49,688,080 bytes, SHA-256 `4fc902667bad24c7451026941e7c5e498551d4f4be828ccc98fddd62d3e37b25`, MD5 matches UniProt's metalink. ProtT5 per-protein, 1,024 values, float16, 20,649 datasets keyed by accession (README: ProtT5; sequences over 12,000 residues excluded).
- `reference_proteomes/Eukaryota/UP000005640/UP000005640_9606.fasta.gz`, 7,740,211 bytes, `9ff6719ed2f8cd86614277fec86e729d26c3cd1f8edd95e8f8d44b219f9bee01`.
- `complete/docs/keywlist.txt`, 654,974 bytes, `f8632e2f0674f6c183063af9c60c197c46f466e87c0e18801e519a88ee5dc0d2`.
- Probes: about 1 MB (REST queries for proteome membership and dates).

**Coverage.** 20,324 of 20,429 reviewed proteins have a vector; 325 vectors in the file are unreviewed entries and are ignored. The embedded set is **exactly** the proteome's one-protein-per-gene FASTA (20,652 accessions) minus three. The 105 without a vector: 3 longer than 12,000 residues (Q8WZ42 titin, Q8WXI7 MUC16, Q9H195 MUC3B); 102 not in the one-protein-per-gene set (36 ERVK endogenous retrovirus proteins, 13 with no gene symbol, 7 mitochondrially encoded humanin-like peptides, 46 others such as ARF/Q8N726 of CDKN2A and ALEX/P84996 of GNAS); 0 unexplained. 88 of the 102 share a gene symbol with a placed protein. The plan's "the file omits only the three longest" is wrong: it omits 105 reviewed proteins.

**Compression** (recall of each protein's ten exact cosine neighbours on the original vectors; 20,324 proteins):

| Projection | Reduced | One byte |
|---|---|---|
| uncentred SVD, 128 | 0.8524 | 0.8515 |
| uncentred SVD, 192 | 0.8993 | 0.8974 |
| **uncentred SVD, 256 (chosen)** | **0.9258** | **0.9233** |
| uncentred SVD, 384 | 0.9562 | 0.9519 |
| uncentred SVD, 512 | 0.9732 | 0.9667 |
| centred PCA, 256 | — | 0.8459 (reduced) |
| all 1,024 values, one byte | — | 0.9951 |

Rule: smallest size with one-byte recall ≥ 0.9. Centring costs recall because cosine is measured from the origin. The vectors file is 5,232,396 bytes (3,533,620 gzipped).

**Layout comparison** (cosine distance in the original space; T trustworthiness, C continuity, kept = share of ten/fifty neighbours kept):

| Layout | T@10 | C@10 | kept@10 | T@50 | C@50 | kept@50 |
|---|---|---|---|---|---|---|
| PCA | 0.7757 | 0.9222 | 0.0313 | 0.7743 | 0.9011 | 0.0565 |
| UMAP 15, 0.1 | 0.9604 | 0.9632 | 0.3515 | 0.9207 | 0.8906 | 0.3539 |
| UMAP 30, 0.05 | 0.9553 | 0.9761 | 0.3031 | 0.9309 | 0.9330 | 0.3522 |
| UMAP 50, 0.3 | 0.9217 | 0.9797 | 0.2206 | 0.9081 | 0.9488 | 0.3049 |
| t-SNE perplexity 30 | 0.9887 | 0.9746 | 0.5453 | 0.9592 | 0.9467 | 0.4323 |
| **t-SNE perplexity 50 (chosen)** | 0.9873 | 0.9739 | 0.5320 | 0.9614 | 0.9485 | 0.4400 |

Rule: highest mean of T and C at 10 and 50 (0.9678 against 0.9673 for perplexity 30). The data overrides the plan's UMAP. The re-derivation recomputes these; t-SNE is multi-threaded, so expect the last digits to move.

**Function transfer** (leave one out, ten nearest neighbours by cosine, CAFA F-max; ground truth EXP, IDA, IPI, IMP, IGI, IEP, TAS, IC without GO:0005515; no propagation, because the GO ontology is not a UniProt download):

| Aspect | Proteins | Neighbours | No shared family | Naive |
|---|---|---|---|---|
| Molecular function | 10,641 | 0.344 | 0.177 | 0.091 |
| Biological process | 11,993 | 0.224 | 0.113 | 0.047 |
| Cellular component | 13,797 | 0.524 | 0.472 | 0.322 |

Precision, recall, threshold and coverage at F-max are in `derived.lock.json`. These do not depend on the layout or groups and should come out the same.

**Groups.** Louvain on the 15-nearest-neighbour graph. Resolutions measured (labels and family check by the committed code):

| Resolution | Groups | Median | Largest | Labelled | Kinases' largest group: share of family, purity, label | Histones' largest group label |
|---|---|---|---|---|---|---|
| 1 | 43 | 267 | 1,991 | 43 | 0.555, 0.164, "Cytoplasm" | "cytoplasmic translation" (with ribosomal proteins) |
| 3 | 88 | 197 | 904 | 88 | 0.427, 0.925, "Serine/threonine-protein kinase" | "cytoplasmic translation" |
| 6 | 135 | 122 | 541 | 135 | 0.471, 0.920, "protein kinase superfamily" | "structural constituent of chromatin", purity 0.877 |
| 10 | 188 | 94 | 335 | 187 | 0.427, 0.921 | same as 6 |

Decided: choose by a readability rule that does not look at the family check, the coarsest resolution whose largest group is at most 3% of the map. That picks **6** (541 = 2.7%). This rule is committed in `derive.py` (30a2aec) but its run was interrupted.

**Colour classes** (counts on the full build): signalling molecule 394; channel or transporter 2,051; receptor 1,600; immune system 642; gene regulation and DNA binding 2,783; enzyme 3,686; RNA processing and translation 653; structure and movement 1,452; other 2,483; not classified 4,685. Proposal, needs review.

**Atlas-full sizes** (first map; points, vectors and unplaced do not change with the groups): points 183,877 bytes (92% of the 200,000 target; 160,631 gzipped); proteins index 3,237,745 (507,174 gzipped); vectors 5,232,396; groups 45,850; unplaced 28,538; manifest 18,160. Full build: 208.5 s wall, 1.59 GB peak, under CPU contention.

**Mutation 1 of 3 done (compression).** Rounding changed to truncation in `quantise_rows`: `test_rounding_is_half_away_from_zero_and_the_peak_is_127` failed (`[127, -63, 0, 0] != [127, -64, 1, 0]`), and on the full data the check `compact_vectors: the bytes whose recall was measured` failed (`69aaf9825265701d…` against `8ad3f20327b1253e…`). Restored; `git diff` shows only the docstring figure, since committed.

## Next steps to resume, in order

1. In `forge/`: `uv sync --locked --group analysis`, then `uv run --locked --group analysis python -m forge derive map --tables ../build/tables/full` (about 16 minutes). It re-pins `derived/similarity-map.full.parquet` and the map entry of `derived.lock.json`, keeping the projection entry.
2. `uv run --locked python -m forge sample cut` to re-cut the sample map (the other snapshots come out byte-identical).
3. `uv run --locked pytest`, then `uv run --locked python -m forge build --profile sample --out ../build/tables/sample --atlas-out ../build/release/atlas-sample` twice into separate caches and compare hashes; then the full build with `--atlas-out ../build/release/atlas-full`. Record the groups table (largest 30), the family check and the final file sizes.
4. Check the figures in `docs/data/reading-the-map.md` against the final map; commit `forge/derived/`, `forge/derived.lock.json`, the two tests and the page.
5. Mutations 2 and 3 through the CLI: re-pin a changed P04637 vector in the sample snapshot (script idea: add 0.5 to its first value, update the lock's sample sha256) and see `map_positions: the layout matches the vectors it was computed from` fail; make `benjamini_hochberg` return the raw p-values and see `group_terms: q-values are Benjamini-Hochberg's` fail. Restore each with `git checkout`.
6. Fresh clone of `v2`, install, `corepack pnpm check:all`. Then push `v2`; the push starts CI and the full workflow (the lock changed). Download the `forge-atlas-full` artifact and compare its hashes with the local atlas-full.
7. Write `docs/build/reports/phase-2d.md` with "What the data taught us", commit, push.

Note for step 2E, already in `docs/formats/points-v1.md`: `decodePoints` must accept version 1, allow rows whose x and y are both NaN and reject half-NaN rows, and the manifest parser must accept `release/1`, `points/1` and `protein-index/1`.
