STATUS: DONE
Exit criteria: 12 of 12 passed
Commits: 2da478e..1fa3e32 on v2 (21 commits of mine, the pause note among them, plus the orchestrator's 3394f67 and 8660c22), then this report's commit, which also deletes the pause note. Pushed after `check:all` passed in a fresh clone of 1fa3e32; CI run 46341880803 (push) and 46341882839 (pull request) green on 1fa3e32; full-build workflow run 46341880810 green, its `atlas-full` byte-identical to this machine's.

The step was paused for four days (2026-11-25 to 2026-11-29) at the orchestrator's request. Nothing was lost; the one computation interrupted, a re-derivation of the map, wrote nothing and was rerun.

## Exit criteria

"Fresh clone" means `git clone --branch v2 <this repository> <scratch>/clone` at 1fa3e32, with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`, Node 20.19.0, uv 0.11.29, Python 3.12.8, macOS on an Apple M3 Pro, while other processes loaded the machine.

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Fresh clone: install, `check:all` exit 0, `atlas-sample` built offline in it | Pass | `corepack pnpm install --frozen-lockfile` → `Done in 2.6s using pnpm v10.34.9`; `(cd forge && uv sync --frozen)`; `corepack pnpm e2e:install`; `corepack pnpm check:all` → `EXIT 0` in 52.9 s. Details below |
| 2 | Two `atlas-sample` builds byte-identical; `atlas-full` here equals the runner's | Pass | Two builds into empty caches (`--cache <scratch>/cache-a`, `cache-b`): `diff` of `shasum -a 256` over both atlas folders and both table folders → no difference. `atlas-full` hashes below; the runner's, from artifacts `forge-atlas-full` and `forge-tables-full` of run 46341880810 (`gh run download`): `diff` of the hashes → **no difference in any of the 6 atlas files or the 23 table-release files**. The runner's log: `checks: 57 passed, 0 failed`, `first paint: points file 183877 bytes`, `wall time 116.9 s`, `Maximum resident set size (kbytes): 1435688`, `Full build took 118 seconds, including downloads.` |
| 3 | Coverage, and every protein without an embedding with its reason | Pass | 20,324 of 20,429; 105 without, each with a reason derived from the pinned files: below |
| 4 | Both recalls, for the chosen settings and alternatives | Pass | 256 dimensions: 0.9258 after projection, **0.9233** after one byte; five sizes and two other methods below |
| 5 | Layout comparison, the choice, the pinned artifact's provenance | Pass | Six layouts below; t-SNE perplexity 50 chosen by a written rule; provenance in `forge/derived.lock.json` |
| 6 | Function transfer per GO aspect beside the naive baseline, with protocol and limits | Pass | F-max 0.344 / 0.224 / 0.524 against naive 0.091 / 0.047 / 0.322; below |
| 7 | Groups: count, labelled, the largest thirty, the family check | Pass | 135 groups, 127 labelled; tables below |
| 8 | Colour classes with counts | Pass | Below |
| 9 | Every file of `atlas-full` with its size; first paint against 200 KB | Pass | Points file 183,877 bytes, 92% of 200,000 (160,631 gzipped); below |
| 10 | Three mutations seen to fail, then restored | Pass | Compression, layout pinning, labelling statistics: below |
| 11 | Decision record, reading-the-map page, format documents, dictionary | Pass | [ADR 12](../../adr/0012-pinned-derived-artifacts.md); [`reading-the-map.md`](../../data/reading-the-map.md); [`points-v1.md`](../../formats/points-v1.md), [`vectors-q8-v0.md`](../../formats/vectors-q8-v0.md), [`atlas-release-v1.md`](../../formats/atlas-release-v1.md); [`dictionary.md`](../../data/dictionary.md) regenerated, `forge dictionary --check` → `dictionary.md is up to date` |
| 12 | Tree clean, small commits, CI green for the last pushed commit | Pass | `git status --short` empty; 21 commits, one concern each; CI run 46341880803 on 1fa3e32: success, 5 of 5 jobs; CodeQL, Deploy (deploy step skipped as designed) and Preview also succeeded. This report's commit gets its own run, given in my reply. `git grep` for local paths and the username in committed files → nothing |

### 1. The fresh-clone run

Its output includes: `Tests 95 passed (95)` (protocol), `7 passed` (ui), `29 passed` (engine), `35 passed` (query), `99 passed` (web), `First-load JavaScript: 99.6 KB gzip, within the 150.0 KB budget.`, `All checks passed!` (ruff), mypy clean, `246 passed in 23.55s` (pytest, with `--disable-socket`), `16 sources, 6 verified, checked against 2026-11-29.`, six `ok` lines from `forge lock verify` (the three new snapshots among them), `dictionary.md is up to date`, `checks: 57 passed, 0 failed`, `release atlas-sample written to ../build/release/atlas-sample`, `first paint: points file 1816 bytes`, and `20 passed (4.1s)` (Playwright). The sample build runs under the offline guard, so it opened no connection.

The ledger check ran against 2026-11-29, four days after the rows were checked; nothing in the ledger or in any artifact depends on the date beyond that 180-day rule, so the pause changed nothing.

### 2. The two builds

`atlas-sample` (both builds, and the fresh clone's from `check:all`, identical):

```
34218df417b407273313be7271bc9c3c59dede7c50fe8771ad68f79ac920ac97  groups.34218df417b40727.json
a93b3af1459b97869563134aefe3cc4f9938de8df7000e8445b2bfd533a0697a  manifest.json
e84b73005ef0d90b3d07d0c6d03a3f5d9104dbfec3e84c224ddded44c0be490d  points.e84b73005ef0d90b.bin
52d0e08e5da835e2a3bf9eb1e7729876316079ee780c904ff30ebe7fdbffec90  proteins.52d0e08e5da835e2.json
41ea5e967018c6b3d947a61508c2c5cd284d9eb9865fc8c468dc52a507f7053f  unplaced.41ea5e967018c6b3.json
058dc2700098aabc3cacaf07b224508883bfaddf10de49c7260e65b744934feb  vectors.058dc2700098aabc.bin
```

`atlas-full`, this machine (`python -m forge build --profile full --out ../build/tables/full --atlas-out ../build/release/atlas-full` → `checks: 57 passed, 0 failed`, `wall time 62.5 s`, `1834090496 maximum resident set size`):

```
6a6ae2610fab24466c659f6128c8eec90c2911b21c8d1de250880eb8a52e41a4  groups.6a6ae2610fab2446.json
fede9d842b7ead9012f2817c7bf88aa4e41750bd58088525c9dc86a7f0056cf9  manifest.json
ba8903572bf7ba616b2d3569d154d8041e9b74e95060f89dd6b706165ba96a5e  points.ba8903572bf7ba61.bin
3b3d50e5a2b2de4c0880265320c42772f3fe237328236d37482d454ba5e57659  proteins.3b3d50e5a2b2de4c.json
1098a962a3acd6f42c7d4788ea7b24b4ec3c97eae5845ecca4712f17079db508  unplaced.1098a962a3acd6f4.json
29bb9803a69f68fa4911040f006952649c5834bad19c08c15db6f2c7f922b7b8  vectors.29bb9803a69f68fa.bin
```

### 3. Coverage: the 105 proteins without an embedding

Command: the embeddings stage of the full build (`python -m forge build --profile full ...`), check `embedding_coverage: every protein without a vector has a reason` → `20324 embedded; without a vector, each with its reason: 3 longer_than_12000, 102 not_in_gene_set`; `embedding_coverage: no gap is unexplained` → passed. The list is in the stage report in `tables-full/manifest.json` and, with each reason in words, in the atlas release's `unplaced` file.

How the reasons were established, not assumed: UniProt's README says sequences over 12,000 residues are excluded. The rest did not fit that story, so I compared the file's 20,649 keys with the human reference proteome's one-protein-per-gene FASTA (`UP000005640_9606.fasta.gz`, 20,652 accessions): **the embedded set is exactly that FASTA minus the three proteins over 12,000 residues**. Every reviewed protein outside the FASTA has no vector. The build now derives each reason from these two pinned files and the protein's length; a third reason, `unexplained`, would fire for a protein in the FASTA, short enough, and still missing. There are none.

- **Longer than 12,000 residues (3):** Q8WZ42 TTN (34,350), Q8WXI7 MUC16 (14,507), Q9H195 MUC3B (13,477).
- **Not in the one-protein-per-gene set (102):** 36 proteins of endogenous retrovirus K loci (ERVK-5 to ERVK-25: Gag, Pro, Env, Rec; for example P63119, Q69384, Q9UKH3); 13 with no gene symbol: six peptides of 4 to 11 residues with UniProt entries from 1986 to 1991 (P01358, P01858, P02728, P02729, P22103, P69208) and seven whole immunoglobulin chains assembled from gene segments (P0DOX2 to P0DOX8); 7 encoded by the mitochondrial genome or in its rRNA genes (humanin, Q8IVG9, and humanin-like peptides A0A3G1DIU6, A0A3G1DJK2, A0A3G1DJL1, A0A3G1DJL7, A0A3G1DJN1, C0HME5); and 46 others, 45 of them second products of a gene whose main product is placed, such as Q8N726 (ARF, from CDKN2A, which also makes p16), P84996 (ALEX, from GNAS), Q13948 (CASP, from CUX1), Q9Y3U8 (RPL36), Q13765 (NACA). 88 of the 102 share a gene symbol with a placed protein; the unplaced file lists it so the interface can say so.

325 vectors in the file belong to unreviewed entries of the reference proteome and are not used.

### 4. Compression

Command: `uv run --group analysis python -m forge derive projection --tables ../build/tables/full`. Recall: for each of the 20,324 proteins, the share of its ten nearest neighbours by exact cosine similarity on the original 1,024 values that are still among its ten nearest; the mean.

| Vectors | After projection | After one byte per value | Bytes per protein |
|---|---|---|---|
| uncentred SVD, 128 | 0.8524 | 0.8515 | 128 |
| uncentred SVD, 192 | 0.8993 | 0.8974 | 192 |
| **uncentred SVD, 256 (chosen)** | **0.9258** | **0.9233** | 256 |
| uncentred SVD, 384 | 0.9562 | 0.9519 | 384 |
| uncentred SVD, 512 | 0.9732 | 0.9667 | 512 |
| centred PCA, 256 | 0.8459 | — | 256 |
| all 1,024 values, one byte | — | 0.9951 | 1,024 |

Rule, written before the run in `derive.py`: the smallest size whose one-byte recall is at least 0.9. The "one byte" figure for 256 is measured on exactly the bytes the build ships: the projection's provenance records their SHA-256 and the check `compact_vectors: the bytes whose recall was measured` compares it on every full build. **What changed from the plan:** ordinary PCA centres the data first; on these vectors that alone costs recall (0.86 even with all dimensions kept, in an exploratory run), because cosine similarity is measured from the origin and ProtT5 vectors share a large common direction. The projection is therefore uncentred, and stored as int16 so a build applies it in exact integer arithmetic (decision record 12).

### 5. The layout comparison

Command: `uv run --group analysis python -m forge derive map --tables ../build/tables/full` (555 s). Distances: cosine in the original space, Euclidean on the map. T trustworthiness, C continuity (Venna and Kaski), kept: the share of each protein's k nearest neighbours in the original space that are its k nearest on the map.

| Layout | T@10 | C@10 | kept@10 | T@50 | C@50 | kept@50 |
|---|---|---|---|---|---|---|
| PCA, two components | 0.7757 | 0.9222 | 0.0313 | 0.7743 | 0.9011 | 0.0565 |
| UMAP, 15 neighbours, min. distance 0.1 | 0.9604 | 0.9632 | 0.3515 | 0.9207 | 0.8906 | 0.3539 |
| UMAP, 30, 0.05 | 0.9553 | 0.9761 | 0.3031 | 0.9309 | 0.9330 | 0.3522 |
| UMAP, 50, 0.3 | 0.9217 | 0.9797 | 0.2206 | 0.9081 | 0.9488 | 0.3049 |
| t-SNE, perplexity 30 | 0.9887 | 0.9746 | 0.5453 | 0.9592 | 0.9467 | 0.4323 |
| **t-SNE, perplexity 50 (chosen)** | 0.9873 | 0.9739 | 0.5320 | 0.9614 | 0.9485 | 0.4400 |

Rule: the highest mean of T and C at 10 and 50 (perplexity 50: 0.9678; perplexity 30: 0.9673). Both t-SNE settings beat every UMAP setting on trustworthiness and on neighbours kept, at 10 and at 50. On continuity two UMAP settings are slightly higher: UMAP 50/0.3 by 0.006 at 10 and 0.0003 at 50, UMAP 30/0.05 by 0.002 at 10. **The plan named UMAP; the data chose t-SNE.** Running the derivation twice four days apart gave the same six rows to four digits and a byte-identical points file, but that is one machine; the decision record does not rely on it.

Provenance pinned with `forge/derived/similarity-map.full.parquet` (1,070,482 bytes, SHA-256 `2c33e88334b56c55…`): the command, method and seed (42), the comparison table above, the group method and its resolution comparison, the function-transfer results, the downloads it was computed from (embeddings `4fc90266…`, UniProt XML `42160893…`), libraries (numpy 2.5.5, h5py 3.16.0, scikit-learn 1.9.1, umap-learn 0.6.0, networkx 3.7) and platform (Darwin arm64, Python 3.12.8). Each row also carries the SHA-256 of its protein's embedding; the build refuses the layout for any protein whose vector differs (mutation 2). The projection is pinned the same way (`forge/derived/projection.npy`, 524,416 bytes, `fed5e2f5277625bb…`).

### 6. Function transfer

Protocol: leave one out. For each GO aspect, the proteins with at least one ground-truth term in it; each protein's terms hidden and predicted from its ten nearest other such proteins by cosine similarity of the original vectors, each term scored by the similarity-weighted share of neighbours carrying it. Naive: every term scored by its frequency among the other proteins. Scored by CAFA's protein-centred F-max over thresholds 0.01 to 1.00. Ground truth: UniProt 2026_04 GO annotations with evidence EXP, IDA, IPI, IMP, IGI, IEP, TAS or IC, any assigner, without GO:0005515 protein binding (as CAFA does).

| Aspect | Proteins | Terms | Neighbours | No shared family | Naive |
|---|---|---|---|---|---|
| Molecular function | 10,641 | 4,149 | **0.344** (P 0.364, R 0.326, t 0.21) | 0.177 | 0.091 |
| Biological process | 11,993 | 7,954 | **0.224** (P 0.302, R 0.178, t 0.21) | 0.113 | 0.047 |
| Cellular component | 13,797 | 1,530 | **0.524** (P 0.536, R 0.513, t 0.30) | 0.472 | 0.322 |

Limits, stated in the release manifest too:

- **Close relatives flatter it.** A paralogue's annotations often come from the same papers. The "no shared family" column drops every neighbour in any UniProt family level the protein belongs to: F-max halves for function and process, so about two thirds of the advantage over the naive baseline comes from family. Proteins without a family annotation are not filtered, so this control is partial.
- **No propagation.** CAFA scores against terms propagated up the GO graph. The ontology is not a UniProt download, so a prediction of the true term's parent counts as wrong here; every number is lower than a CAFA number would be, and not comparable to published ones.
- It is a sanity check that neighbourhoods on the map carry biology. It is not a function predictor and the product must not present it as one.

### 7. Groups

Louvain communities of the 15-nearest-neighbour cosine graph (original vectors), resolution chosen by a readability rule that does not look at the family check: the coarsest resolution whose largest group holds at most 3% of placed proteins.

| Resolution | Groups | Median size | Largest | Modularity |
|---|---|---|---|---|
| 1 | 43 | 267 | 1,991 | 0.806 |
| 3 | 88 | 197 | 904 | 0.786 |
| **6 (chosen)** | **135** | 122 | 541 | 0.760 |
| 10 | 188 | 94 | 335 | 0.731 |

Labels: 100,219 tests (every annotation carried by at least one member of a group), 13,085 significant (q ≤ 0.01 by Benjamini–Hochberg over all tests, fold ≥ 2, at least 3 members). A label must also be carried by at least a fifth of the group (see choice 4). **127 of 135 groups are labelled**: 68 by a keyword, 38 by a UniProt family, 21 by a GO term. The eight without a label (2,401 proteins) are less studied than the rest: mean annotation score 3.54 against 4.56, and 21% of their names begin "Uncharacterized" or "Putative" against 2%.

The thirty largest, as the full build wrote them (share = members carrying the label term):

| Group | Size | Label | Source | Share | Fold | q | Next terms |
|---|---|---|---|---|---|---|---|
| 0 | 541 | DNA-binding transcription factor activity, RNA polymerase II-specific | go | 86% | 14.2 | 0 | chromatin; DNA-binding |
| 1 | 539 | S-adenosyl-L-methionine | keyword | 21% | 22.7 | 2.8e-127 | Methyltransferase; Transferase |
| 2 | 528 | *no label* | | | | | |
| 3 | 446 | *no label* | | | | | |
| 4 | 383 | krueppel C2H2-type zinc-finger protein family | family | 93% | 35.0 | 0 | Zinc-finger; Zinc |
| 5 | 361 | Phosphoprotein | keyword | 87% | 2.1 | 1.1e-72 | Coiled coil; Cytoplasm |
| 6 | 334 | Coiled coil | keyword | 31% | 2.9 | 2.1e-22 | Cytoskeleton |
| 7 | 323 | Signal | keyword | 96% | 5.4 | 1.1e-213 | Disulfide bond; EGF-like domain |
| 8 | 320 | Acetylation | keyword | 57% | 3.3 | 1.4e-56 | mitochondrial matrix; mitochondrion |
| 9 | 305 | *no label* | | | | | |
| 10 | 294 | Hydrolase | keyword | 62% | 6.7 | 2.7e-110 | Glycoprotein; Signal |
| 11 | 291 | Coiled coil | keyword | 25% | 2.3 | 1.6e-10 | |
| 12 | 283 | Cilium | keyword | 33% | 17.2 | 8.6e-87 | Flagellum; Cytoskeleton |
| 13 | 280 | Olfaction | keyword | 100% | 45.8 | 0 | olfactory receptor activity; Sensory transduction |
| 14 | 274 | G protein-coupled receptor 1 family | family | 97% | 27.0 | 0 | G protein-coupled receptor; Transducer |
| 15 | 272 | RNA binding | go | 40% | 6.4 | 3.6e-57 | nucleolus; Nucleus |
| 16 | 268 | Transmembrane helix | keyword | 88% | 3.4 | 5.7e-102 | Transmembrane; Membrane |
| 17 | 262 | Helicase | keyword | 21% | 34.3 | 5.9e-68 | DNA damage; DNA repair |
| 18 | 260 | *no label* | | | | | |
| 19 | 259 | Coiled coil | keyword | 86% | 8.1 | 6.5e-178 | centrosome; Cytoskeleton |
| 20 | 255 | Hydrolase | keyword | 45% | 4.9 | 4.2e-49 | cytosol; Metal-binding |
| 21 | 254 | *no label* | | | | | |
| 22 | 252 | WD repeat | keyword | 74% | 53.0 | 6.7e-316 | Repeat; Cytoskeleton |
| 23 | 251 | Signal-anchor | keyword | 61% | 26.5 | 9.9e-188 | Golgi apparatus; Golgi membrane |
| 24 | 251 | protein kinase superfamily | family | 92% | 38.2 | 0 | Serine/threonine-protein kinase; Kinase |
| 25 | 250 | Transcription regulation | keyword | 60% | 5.2 | 2.4e-74 | Transcription; Nucleus |
| 26 | 250 | *no label* | | | | | |
| 27 | 243 | Transport | keyword | 30% | 3.0 | 1.4e-16 | cytosol; Acetylation |
| 28 | 238 | Transcription regulation | keyword | 69% | 5.9 | 2.2e-95 | Transcription; chromatin |
| 29 | 233 | TPR repeat | keyword | 29% | 35.2 | 1.2e-85 | protein folding; Chaperone |

A q of 0 is below the smallest double; such ties are ordered by their exact values. Several labels are broad (Phosphoprotein, Coiled coil, Signal, Transmembrane helix): what those members most clearly share is a sequence feature, not a role. That is honest, but a reviewer may want a rule that prefers families and functions when they pass; noted below.

**Family check** (families defined from curated data alone, never from the map; from the groups stage report):

| Family | Members | Placed | Groups holding them | Groups for 90% | Largest group (size) | Family in it | Purity | Its label |
|---|---|---|---|---|---|---|---|---|
| Protein kinases (UniProt "protein kinase superfamily") | 491 | 490 | 33 | 13 | 24 (251) | 231 (47%) | 92% | protein kinase superfamily |
| Olfactory receptors (keywords Olfaction and GPCR) | 429 | 429 | 4 | 3 | 13 (280) | 278 (65%) | 99% | Olfaction |
| C2H2 zinc-finger proteins (UniProt krueppel C2H2 family) | 543 | 543 | 13 | 3 | 4 (383) | 358 (66%) | 94% | krueppel C2H2-type zinc-finger protein family |
| Ribosomal proteins, cytosolic | 97 | 96 | 5 | 1 | 62 (137) | 90 (94%) | 66% | Ribonucleoprotein |
| Ribosomal proteins, mitochondrial | 83 | 83 | 11 | 5 | 37 (208) | 56 (68%) | 27% | mitochondrion |
| Histones (UniProt families "histone H…") | 63 | 63 | 5 | 2 | 106 (57) | 50 (79%) | 88% | structural constituent of chromatin |
| Immunoglobulin gene segments (IGH/IGK/IGL V, D, J, C) | 154 | 154 | 5 | 2 | 84 (84) | 84 (55%) | 100% | immunoglobulin complex |

Six of the seven families have a largest group that they dominate (66% to 100% purity) and that is labelled by the family or its function. The **mitochondrial ribosomal proteins** are the exception: split over eleven groups, only 27% of their largest (labelled "mitochondrion"). A plausible reason, not tested here, is that many of them have little sequence in common with each other. **Kinases are split** over 33 groups, 13 of them needed to hold 90%; the largest holds 47% of the family at 92% purity and is labelled "protein kinase superfamily". Where the rest sit was not examined. The olfactory receptors need three groups for 90% and the zinc fingers three, the immunoglobulin segments two.

### 8. Colour classes

GenomeCanvas's proposal over UniProt's curated keywords, first match wins, in this order (the rule is in the dictionary and every atlas manifest; marked as needing a biologist's review):

| Class | Proteins |
|---|---|
| Signalling molecule | 394 |
| Channel or transporter | 2,051 |
| Receptor | 1,600 |
| Immune system | 642 |
| Gene regulation and DNA binding | 2,783 |
| Enzyme | 3,686 |
| RNA processing and translation | 653 |
| Structure and movement | 1,452 |
| Other (has a Molecular function or Biological process keyword, none of the above) | 2,483 |
| Not classified (no such keyword) | 4,685 |

All 49 keywords in the rule are checked against UniProt's vocabulary on every build.

### 9. The atlas release

| File | Format | Bytes | gzip -9 |
|---|---|---|---|
| `points.ba8903572bf7ba61.bin` | points/1 | **183,877** | 160,631 |
| `proteins.3b3d50e5a2b2de4c.json` | protein-index/1 | 3,248,445 | 518,646 |
| `groups.6a6ae2610fab2446.json` | groups/0 | 131,739 | 35,176 |
| `vectors.29bb9803a69f68fa.bin` | vectors-q8/0 | 5,232,396 | 3,533,620 |
| `unplaced.1098a962a3acd6f4.json` | unplaced/0 | 28,538 | 1,576 |
| `manifest.json` | release/1 | 19,065 | 5,537 |

**First paint:** the points file is all a first paint of the whole map needs: 183,877 bytes, 92% of the 200,000-byte target (16 + 9 × 20,429; it does not grow with the NaN rows). Over the wire with gzip it is 160,631. A first paint that also shows names would need the index, 519 KB gzipped; step 2E should load it after the points, or split it. The vectors are for search and load on demand.

The new tables in `tables-full`: embedding_coverage 20,429 rows (831,631 bytes), compact_vectors 20,324 (3,469,234), keyword_list 1,191 (32,930), colour_classes 20,429 (99,495), map_positions 20,429 (1,073,075), groups 135 (8,988), group_terms 100,219 (2,144,409). The table release is now 62.3 MB.

### 10. Mutations

Each seen to fail, then restored with `git checkout`, `lock verify` and the tests passing again.

1. **Compression.** `quantise_rows` made to truncate instead of round. `test_rounding_is_half_away_from_zero_and_the_peak_is_127` failed: `[127, -63, 0, 0] == [127, -64, 1, 0]`. On the full data the embeddings stage stopped the build: `FAILED compact_vectors: the bytes whose recall was measured (the compact vectors' SHA-256 is 69aaf9825265701d…, but the recall in the release was measured on 8ad3f20327b1253e…)`.
2. **Layout pinning.** TP53's vector (P04637) changed by 0.5 in its first value in the committed sample snapshot, re-pinned in the lock as if UniProt had shipped it; `python -m forge build --profile sample` → `checks: 54 passed, 1 failed`, `FAILED (error) map_positions: the layout matches the vectors it was computed from: the pinned layout was computed from other vectors for 1 protein(s); it is refused. Compute it again with python -m forge derive map ['P04637']`, exit 1. The same case, a pinned row recorded for another vector, and a map whose recorded downloads differ from the lock (`build stopped before any stage ran … compute it again`) are tests in `atlas/test_atlas_build.py`.
3. **Labelling statistics.** `benjamini_hochberg` made to return the raw p-values: `FAILED (error) group_terms: q-values are Benjamini-Hochberg's: 4984 q-value(s) that are not Benjamini-Hochberg's ['test 0: q 0.1292…, expected 0.1645…', …]`, and `test_benjamini_hochberg_matches_a_worked_example` failed. With raw p-values the sample would have had 23 labelled groups instead of 21. My first version of this check only tested bounds (p ≤ q ≤ p·m/rank, rising with p), which raw p-values pass; I rewrote it to recompute q independently before running the mutation.

## What was built

**A. The frame** (`forge/src/forge/pipeline/`). `derived.py`: `forge/derived.lock.json`, each derived artifact with its full and sample variants (path under `forge/derived/`, bytes, SHA-256), the downloads it was computed from and its provenance. The runner verifies the bytes, refuses an artifact whose recorded inputs are not the downloads pinned now, keys the stage cache on it, and passes it to the stage and the checks; the table manifest gets a `derived` section. New column types `float32`, `float64`, `binary`.

**B. The atlas stages** (`forge/src/forge/atlas/`, five stages, 14 checks, 57 in all now). `embeddings`: reads the HDF5 for reviewed accessions, accounts for every protein (`embedding_coverage`), converts vectors to exact integers and makes `compact_vectors` with the pinned projection, in integers. `keyword_list`: UniProt's vocabulary. `classes`: the colour rule. `map`: positions from the pinned layout, refused row by row if the vector differs. `groups`: exact hypergeometric tests, Benjamini–Hochberg, labels, and the family check in the stage report.

**C. The atlas release** (`atlas/release.py`, `points.py`, `atlas/vectors.py`): `python -m forge build … --atlas-out <folder>` writes `atlas-sample` or `atlas-full`. Formats in `docs/formats/`.

**D. Derivation** (`derive.py`, `evaluation.py`; optional group `analysis`): `derive projection`, `derive map`; `sample cut` also cuts the three new snapshots and the sample map.

**E. Downloads and sample.** Three UniProt 2026_04 files, 58.1 MB: `embeddings/UP000005640_9606/per-protein.h5` (49,688,080 bytes, MD5 equal to UniProt's metalink), the proteome's `UP000005640_9606.fasta.gz` (7,740,211) and `keywlist.txt` (654,974); about 1 MB of REST probes. Committed: sample snapshots 477,952 + 130,993 + 172,095 bytes, derived artifacts 1.6 MB. Re-cutting the snapshots gives identical bytes. `lock refresh uniprot` re-pins all three with the XML.

**F. CI and documents.** CI's Python job and `check:py` build `atlas-sample` offline; the full workflow builds `atlas-full`, keeps it as artifact `forge-atlas-full`, and also runs when `derived.lock.json` changes. README, `CLAUDE.md` Commands, repository map, licensing table and ledger note updated.

## Choices that differ from the work order or the plan, or that it left open

1. **t-SNE, not UMAP.** The plan names UMAP; on every local measure t-SNE preserved more (section 5).
2. **The projection is uncentred.** The plan says "reduced to 256 dimensions"; ordinary centred PCA would have kept 0.846 of neighbours, under the order's 0.9 floor. Uncentred SVD keeps 0.923.
3. **Groups at Louvain resolution 6**, by a stated readability rule; resolution 1 gave 43 groups and labels like "Cytoplasm" for the kinase group.
4. **A coverage floor for labels.** The order asks for labels by significant over-representation only. Significance alone named a 528-protein group "humanin family" from 13 members, and a 305-protein group "CT45 family" from 9. I added a rule: a label must be carried by a fifth of the group. At 0, 0.1, 0.2, 0.25, 0.33 and 0.5 the full map would have 135, 131, 127, 126, 125 and 118 labelled groups; 0.25 already replaced specific labels such as Helicase (54 of 262) with broader ones. A reviewer may prefer another floor.
5. **The 105 unplaced, not 3.** The plan expected only the three longest proteins to be missing and proposed embedding them ourselves or a labelled fallback. The order forbids both, and 102 more are missing for another reason. Covering them would need UniProt's 1.3 GB Swiss-Prot embeddings file (over this step's 100 MB limit) or model inference. Recorded as a follow-up.
6. **The pinned map stores each row's full vector SHA-256** (most of its 1.07 MB) so the refusal is exact. A 16-digit prefix would cut it to about 0.35 MB at no practical loss; I kept the full hash.
7. **Timings are not in the provenance.** The existing test forbids `seconds` in a manifest; the derivation prints them instead (projection about 65 s; map 555 s on 2026-11-29). I removed the fields written by the first run from `derived.lock.json` by hand, before the map was re-derived; the projection's entry is otherwise as computed.
8. **The release manifest is `release/1`**, a new format beside `release/0`; the app still reads `release/0` and is untouched.
9. **The unplaced list says which placed protein shares the gene** (`same_gene_placed`), for 88 of the 102, so the interface can point to it.
10. **The full build's peak memory is now 1.8 GB** (from 1.56 GB), mostly the stage holding all vectors as integers; a free runner has 16 GB.

## Versions pinned

Checked against PyPI on 2026-11-25; not changed since.

| Name | Version | Where |
|---|---|---|
| numpy | 2.5.5 | build (latest) |
| h5py | 3.16.0 | build (latest; ships no types, so mypy skips it) |
| scikit-learn | 1.9.1 | analysis group only |
| umap-learn | 0.6.0 | analysis group only |
| networkx | 3.7 | analysis group only |

## What the data taught us

- **The embeddings file is a gene-centred set, not "Swiss-Prot minus the longest".** UniProt's human embeddings cover the reference proteome's one-protein-per-gene FASTA exactly, minus the three proteins over 12,000 residues. So 105 reviewed proteins have no vector, not three. Most are a gene's second product (ARF beside p16 from CDKN2A, ALEX from GNAS), endogenous retrovirus K proteins, humanin and its mitochondrial relatives, seven whole immunoglobulin chains, and six very short peptides. 88 of the 102 share a gene with a placed protein, which the interface can say. Embedding the 102 from UniProt's 1.3 GB Swiss-Prot file would need a download fourteen times this step's limit; computing them would need model inference, which this step excludes. Recorded as a follow-up, not done.
- **The file also holds 325 unreviewed proteins.** They are ignored; nothing from TrEMBL enters the map.
- **47 groups of identical vectors (106 proteins)**: proteins with identical sequences from different genes (histone H4's copies, for example) get identical embeddings, and so identical positions up to the layout's noise. Their nearest-neighbour order is a tie, broken by row number in every measurement.
- **Cosine similarity and ordinary PCA disagree.** Centring the vectors before reducing them cost recall even with nothing removed (0.86 at all 1,024 dimensions in the exploratory run): ProtT5 vectors share a large common direction, and cosine similarity is measured from the origin. The uncentred projection keeps 0.926 at 256 dimensions where centred PCA keeps 0.846.
- **Quantisation is nearly free; dimension is what costs.** Rounding to one byte loses 0.1 to 0.7 points of recall at the sizes tried; going from 1,024 to 256 dimensions loses 7.
- **t-SNE beat UMAP on this data**, contrary to the plan's choice of UMAP: higher trustworthiness and far more exact neighbours kept (53 to 55% of ten against 22 to 35%), at both 10 and 50 neighbours. Two UMAP settings had slightly higher continuity (by at most 0.006). PCA in two dimensions keeps 3%: the map is not a linear picture of the embedding.
- **Function transfer works, and for function and process about half of it is family.** Ten neighbours beat predicting the most common terms by 3.8 times for molecular function and 4.8 times for biological process. Removing neighbours from the protein's own UniProt families halves those F-max values, which takes away about two thirds of the advantage over the baseline; the cellular-component score falls only from 0.524 to 0.472: location is shared well beyond families.
- **Group granularity decides what a label says.** At Louvain resolution 1 there were 43 groups, the largest 1,991 proteins; the kinase-rich group was labelled "Cytoplasm" and histones sat with cytosolic ribosomal proteins under "cytoplasmic translation", perhaps because both are small, basic proteins that bind nucleic acids; ProtT5 places them close. At resolution 6 the kinases are labelled by their superfamily and the histones separate.
- **Significance is not enough to name a group.** With labels chosen by p-value alone, a 528-protein group was named after 13 humanin-like peptides in it. Large groups of less studied proteins (mean annotation score 3.54 against 4.56) always contain some small, tight family that is hugely enriched. A label now needs a fifth of the members; eight groups go unnamed.
- **Sequence features name many groups.** Phosphoprotein, Coiled coil, Signal and Transmembrane helix label large groups: the embedding groups proteins by shared sequence character as much as by family or role, which is worth saying on the map.
- **4,685 proteins (23%) have no Molecular function or Biological process keyword** and are "not classified" by the colour rule. That is a statement about the curated record, not about the proteins, and the rule says so.
- **Keyword categories are not in the XML.** The colour rule and labels needed UniProt's keyword vocabulary (`keywlist.txt`); every keyword on a protein is in it with the same name (a check).
- **The machine's floating point would have broken reproducibility in four places**: the projection (SVD), the layout, the groups, and the enrichment p-values (log-gamma differs between libm implementations). The first three are pinned; the fourth is computed with whole numbers.

## For step 2E

- `decodePoints` in `packages/query` reads version 0 only. For version 1 it must accept version `1`, allow rows whose x and y are both NaN, reject rows where only one is, and keep rejecting infinity; the renderer must leave NaN rows out of the instance buffer rather than draw them at the origin.
- The manifest parser must accept `release/1`, `points/1`, `protein-index/1`, and the new keys `groups`, `vectors` and `unplaced`, and show `limits` and `sample_notice` where the map is shown.
- The index is 3.2 MB (519 KB gzipped): load it after the points.
- The two worked examples in `docs/formats/points-v1.md` and `vectors-q8-v0.md` are the shared test vectors; they are in the Python tests and could go into `packages/protocol/vectors/`.

## Blocked on the owner

Nothing in this step.

## For the orchestrator to verify

1. **The colour rule and the label coverage floor** are judgements; both are documented and both want a biologist's eye.
2. **The resolution rule** (largest group at most 3%) is a readability choice, not biology.
3. **The function-transfer numbers are not CAFA-comparable** (no propagation), as stated.
4. **`docs/build/STATUS.md` links to `reports/phase-2d-paused.md`**, which this commit deletes as asked; the link will need updating.

## Ideas outside this order

- Embed the 105 unplaced proteins from UniProt's Swiss-Prot embeddings file (1.3 GB) when downloads of that size are allowed, or by inference in Phase 8, labelled as computed by us.
- Prefer a family or function term as a label when one passes the rules and is nearly as significant as a broad sequence-feature keyword.
- Pin the GO ontology (CC BY 4.0) in a later step and propagate annotations, so function transfer can be reported the CAFA way.
- Store only a 16-digit vector-hash prefix in the pinned map to halve the committed size.
