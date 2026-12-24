STATUS: PAUSED
Exit criteria: 0 of 14 passed; the step was stopped at the owner's request about an hour in, during design, before the archive had finished downloading.

# Step 2B: where it stands at the owner's pause (2026-11-29)

**What was asked:** the work order `docs/build/briefs/phase-2b.md` (structures from the AlphaFold DB human proteome archive: coverage and sequence checks, tables, stitched traces for long proteins, backbone files at three levels of detail, byte-identical on macOS and Linux). The working agreement is `CLAUDE.md`; the state of the build is `docs/build/STATUS.md`.

**Nothing is committed but this note, and nothing was pushed.** Three untracked, unfinished modules sit in the working tree under `forge/src/forge/structures/` (described below). They are not wired into any stage, CLI, test or check, so `corepack pnpm check:all` is unaffected by them except that ruff, ruff format and mypy will now see them; they have not been run through those tools and may not pass.

## The archive was not ready, so it was never read

The archive `build/forge-cache/incoming/afdb-human-v6/UP000005640_9606_HUMAN_v6.tar` was still being downloaded by the orchestrator's own background process (not by this session) for the whole of this session. At the pause it was 5,009,547,264 of 5,177,506,304 bytes, and `download.json`, which the orchestrator's process writes after the last byte, did not exist. As instructed, this session did not read, move, hash or pin it. **No fact below comes from the archive.**

## Sections A to G

| Section | State |
|---|---|
| A. The source (pin, licence, UniProt release, runner download) | **Partly done.** Server size confirmed; licence, citations, fragment rule and archive model count read from AlphaFold DB's own pages and files (below). Not done: SHA-256, the read to the end, pinning in `forge/downloads.lock.json`, the ledger row, the runner download measurement (A3). |
| B. Every protein accounted for | **Not started**, apart from reading the model file format. |
| C. What is read from each model | **Partly done.** An mmCIF reader is written and tried on one real model file (fetched singly, not from the archive). No PDB reader, no format comparison, no tables. |
| D. Long proteins (stitching) | **Design only.** The integer superposition routine is written, untested. |
| E. Backbone files | **Design only.** Geometry helpers (frame, reduction to k points, loss measure) written, untested. No binary writer, no format document. |
| F. Determinism | **Design decided** (below) and built into `geometry.py`; nothing proven, no expected hashes, no CI change. |
| G. Sample, CI, documents | **Not started.** The size problem of the sample snapshot was estimated (below). |

## Facts established, with what showed them

**The archive's size on the server.** `curl -sSI https://ftp.ebi.ac.uk/pub/databases/alphafold/latest/UP000005640_9606_HUMAN_v6.tar` on 2026-11-30 04:37 UTC: `HTTP/1.1 200 OK`, `Content-Length: 5177506304`, `Last-Modified: Sun, 24 Aug 2025 10:51:42 GMT`, `ETag: "1349a7a00-63d1a396aab80"`, `Accept-Ranges: bytes`. This matches the expected size.

**The archive holds 23,586 models.** `https://ftp.ebi.ac.uk/pub/databases/alphafold/download_metadata.json` (12 KB, dated 2025-08-24), entry for the human archive: `"archive_name": "UP000005640_9606_HUMAN_v6.tar"`, `"reference_proteome": "UP000005640"`, `"num_predicted_structures": 23586`, `"size_bytes": 5177506304`. With each model in both CIF and PDB, about 47,172 members are expected (expected, not seen).

**What AlphaFold DB's FTP documents** (`https://ftp.ebi.ac.uk/pub/databases/alphafold/README.txt`, dated 2026-11-18, and `CHANGELOG.txt`, dated 2025-10-20, both read in full):
- The archives are "TAR archives of GZIP compressed files for atomic coordinate data in PDB and mmCIF formats".
- The changelog entry of 2025-09-15 (the v6 release) says: "Updated to UniProt 2025_03"; isoform sequences were added; and, for CIF files, global pLDDT `_ma_qa_metric_global.metric_value` was "Fixed ... to be computed as a per-residue average, not per-atom". The entry of 2022-11-01 says structures with consecutive CA–CA distance over 10 Å are filtered out.
- `accession_ids.csv` (8.1 GB) lists accession, first and last residue in UniProt numbering, AFDB identifier and version for every prediction, and `diffs.ndjson.gz` lists changes per release. Neither was downloaded.
- There is no README or licence file in `latest/`.

**Licence, citations, disclaimer, fragments** (read by a web-fetch helper from `https://alphafold.ebi.ac.uk/download`; the FAQ page rendered no text and could not be read):
- "Data is available for academic and commercial use, under a CC-BY-4.0 licence", linking to `https://creativecommons.org/licenses/by/4.0/`. Every model file also says so itself, in `_pdbx_data_usage` ("Data in this file is available under a CC-BY-4.0 license.") and in the PDB file's REMARK 1.
- Citations asked for: Fleming J. et al., "AlphaFold Protein Structure Database and 3D-Beacons: New Data and Capabilities", Journal of Molecular Biology (2025); for the UniProt set, Jumper J. et al., "Highly accurate protein structure prediction with AlphaFold", Nature (2021). The about page also cites Tunyasuvunakool K. et al., Nature (2021), for whole-proteome predictions. Copyright line: "AlphaFold Data Copyright (2022) DeepMind Technologies Limited." (The model files themselves say 2021.)
- Disclaimer: theoretical modelling only; "not validated for, and are not approved for, any clinical use"; not a substitute for medical advice.
- "In the case of proteins longer than 2700 amino acids (aa), AlphaFold provides 1400aa long, overlapping fragments", "currently only available for the human proteome". The page's example: Q8WZ42-F1 covers 1–1400, F2 covers 201–1600. A step of 200 residues is inferred from that example, not stated.
- EMBL-EBI's terms of use (`https://www.ebi.ac.uk/about/terms-of-use/`, "Last revised: 14th October 2026") add no restriction beyond the data owner's, and warn that third-party rights may apply.
- Not found on any page: a statement of one protein per gene, length limits, or rules for non-standard amino acids.

The ledger row `alphafold-db` in `forge/sources.yaml` has **not** been updated; it still says unverified. The facts above are what it needs.

**The model file format**, from one real model fetched singly: `AF-P62805-F1-model_v6.cif` and `.pdb` (histone H4, 103 residues) from `https://alphafold.ebi.ac.uk/files/`. That server answers **403 Forbidden to curl's default user agent** and 200 to the Forge's (`GenomeCanvas-Forge/0.1 (open-source data pipeline)`). The API `https://alphafold.ebi.ac.uk/api/prediction/P62805` returned `"latestVersion":6`, `"modelCreatedDate":"2025-08-01T00:00:00Z"`, `"sequenceVersionDate":"2007-01-23T00:00:00Z"`, `"globalMetricValue":89.81`, and the four confidence-band fractions. In the CIF:
- `_ma_target_ref_db_details` gives `db_name UNP`, `db_accession P62805`, `seq_db_align_begin 1`, `seq_db_align_end 103`, `seq_db_sequence_checksum A9E5DFD3F8B97598` (UniProt's CRC64; the Forge's `forge.uniprot.crc64` recomputes exactly this from the file's sequence) and `seq_db_sequence_version_date 2007-01-23`.
- The sequence is in `_entity_poly.pdbx_seq_one_letter_code_can` (a semicolon text field).
- Per-residue pLDDT is in `_ma_qa_metric_local.metric_value` (two decimals), and every atom's `B_iso_or_equiv` carries its residue's value; for this file the CA B-factors equal the local values exactly.
- `_ma_qa_metric_global.metric_value` is 89.83; the mean of the 103 local values is 89.8326. The file and the API disagree (89.83 against 89.81); the file agrees with its own residues.
- Secondary structure is in `_struct_conf`, from DSSP (`_software` lists "dssp" version 4). Types seen in this file: `HELX_RH_AL_P`, `HELX_RH_3T_P`, `HELX_LH_PP_P`, `TURN_TY1_P`, `BEND`. A strand type was not seen in this file (histone H4 has no sheet), so how strands are written is not yet known.
- `_atom_site` has 800 atoms, coordinates with three decimals, one CA per residue, and SIFTS columns giving each atom's UniProt residue number.
- The PDB file has `DBREF  XXXX A    1   103  UNP    P62805   H4_HUMAN         1    103`, SEQRES records, and CA atoms with the same coordinates and B-factors as the CIF (first atoms compared by eye only).

**Data already on this machine relevant to 2B.** `forge/snapshots/sample-accessions.tsv` contains 11 proteins over 2,700 residues: Q8WZ42 (titin), Q8WXI7 (mucin-16), Q9H195 (MUC3B), P20929 (nebulin), Q8NF91 (SYNE1), P51587 (BRCA2), Q13315 (ATM), A2VEC9, A4UGR9, O14686, O15018, and A0A087WUL8 (over 2,700 residues with no AlphaFold DB link in UniProt). A full table release from an earlier build exists under `build/tables/full/` (ignored by git), including `sequences` and `cross_references`.

## Expected, not established

- If the step is 200 and the window 1,400, a protein of length L > 2,700 has ⌈(L − 1400)/200⌉ + 1 fragments: titin about 166, mucin-16 about 67, MUC3B about 62. Not checked.
- The archive is built from the reference proteome UP000005640, so like UniProt's embeddings it may hold one protein per gene, leaving more than step 2A's 152 proteins without a model. Not checked.
- Since v6 was built on UniProt 2025_03 and the protein list is 2026_04, some models will be of an older sequence. How many is unknown.

## Design decisions taken or leaning, with reasons

**Format to parse: mmCIF.** It alone carries the UniProt accession, the residue window, the sequence and its CRC64, the sequence version date, the global pLDDT and DSSP's secondary structure. The PDB files would be parsed only by a separate cross-check command and a unit test on committed fixtures, comparing CA coordinates, pLDDT and sequence for a stated, hash-chosen sample of models (C2).

**Exact reading.** Coordinates are read from their decimal text as whole thousandths of an ångström and pLDDT as whole hundredths, never through a float. The reader is strict and raises on anything it does not understand.

**Secondary structure mapping (leaning).** Helix: `HELX_RH_AL_P`, `HELX_RH_3T_P`, `HELX_RH_PI_P`. Strand: `STRN` (to be confirmed on a model with a sheet). Other: `HELX_LH_PP_P` (polyproline), `TURN_TY1_P`, `BEND`, and unassigned residues. An unknown type stops the reader.

**Determinism (section F).** The backbone files are too large to pin like step 2D's map, so the arithmetic must be identical everywhere:
- All per-residue arithmetic is integer: coordinates in thousandths of an ångström, sums and means as exact integers, rounding halves to even by integer arithmetic. numpy is used only on integer arrays, where every operation is exact.
- Floating point is confined to the eigenvectors of 3×3 and 4×4 symmetric matrices (a cyclic Jacobi routine written in the Forge, using only +, −, ×, ÷ and square root on Python floats, which IEEE 754 rounds correctly and identically on every platform, in a fixed order) and to summary ratios. No LAPACK, no BLAS, no numpy float reductions, no transcendental functions, no `math.hypot`, `math.dist` or `math.sumprod`.
- A rotation is rounded to whole numbers in units of 2^-30 before it touches a coordinate, so every coordinate written is a function of integers only.
- To be proven as the order asks: expected SHA-256 of every file of the sample structures release committed and compared on every CI run on Linux; then the full release compared between this machine and the runner.

**The frame (E3).** Centre on the integer mean; x along the largest spread, y the next, z = x × y (right-handed, so a protein is never mirrored). Each axis's sign points from the N-terminal half's centre towards the C-terminal half's; if that dot product is exactly zero, towards the first residue from the centre; otherwise left as computed (still identical everywhere). Equal spreads keep the order the eigenvectors came out in.

**Stitching (D), leaning.** Superpose each fragment onto the previous, already placed one, using shared residues with pLDDT ≥ 70 in both (all shared residues if fewer than three), with Horn's quaternion method on exact integer correlations. Each residue of the stitched trace is taken from the fragment in which it is most central, ties to the lower fragment number. Per junction, record shared and confident-shared counts and RMSD over each. Glyph rule, to be stated before looking at the results: a stitched trace gets a whole-protein glyph only if every junction has at least 50 confident shared residues and their RMSD is at most 4 Å; report how many pass at 2, 3, 4 and 6 Å as well. Fragments stay available unchanged, each in its own principal-axis frame.

**Coarse and middle levels (E1), leaning.** k = 16 and 64 points, each the integer mean of a contiguous run of residues (run j is ⌊jn/k⌋ to ⌊(j+1)n/k⌋), with the run's mean pLDDT. A protein with fewer residues than points repeats real positions (each run a single residue) and never invents one. Loss: each residue compared with the point at its place along the reduced trace (linear between run middles), root mean square divided by the radius of gyration, measured on the bytes actually written, reported as a distribution over the proteome.

**File formats (E), leaning, not written.**
- Seven bytes per point, matching the plan's measured figures (112 bytes at 16 points, 448 at 64, 7 bytes per residue): x, y, z as int16 and pLDDT as a uint8 0 to 100.
- Level files: a 16-byte header, a status byte per row (0 no structure, 1 one model, 2 stitched), a unit exponent byte per row (unit = 0.1 Å × 2^e, the smallest that fits), then all positions as int16 (aligned), then all confidences. Rows in the atlas release's order, by accession. An absent row is int16 −32768 (a value no real coordinate may take) and confidence 255: never zeros that look like coordinates.
- Full traces: one file read by byte range, with a header and an index of one 32-byte entry per row (offset, residue count, status, unit exponent, first 16 bytes of the record's SHA-256). The manifest carries the whole file's SHA-256 and also the SHA-256 of the header and index, so a reader can check the index it range-fetched and then each record it fetches (E5).
- Fragments in a separate file of the same shape, one row per fragment.
- A small manifest for `build/release/structures-<profile>/` with sources, licence, model version, counts by status, measured losses and junction errors, and `kind: "predicted"`.

**Coordinates stay out of the published tables.** Leaning towards an `internal` flag on `TableSchema` so a stage can hand traces to the next stage through the stage cache while `build_release_files` leaves them out of the table release.

**Speed.** The parse would read the tar sequentially in the main process and hand members to a process pool in order (results merged in archive order, so the output does not depend on scheduling). The reader filters `_atom_site` rows with a substring test for ` CA ` before splitting them, and then checks one CA per residue, so a skipped row cannot pass unnoticed.

**The sample snapshot problem (G1).** A CA-only cut of a model, gzipped, measured on the histone H4 file, costs about 29 bytes per residue. The sample's long proteins alone come to roughly 500,000 to 560,000 fragment residues (estimated from the fragment rule), so a CA-only snapshot would be around 15 to 20 MB, over the order's 10 MB. Not yet solved. Ideas: keep only the `_atom_site` columns the reader uses (same format, fewer columns); measure before choosing.

## Files in the working tree

All under `forge/src/forge/structures/`, untracked, never run through ruff, mypy or pytest, and with no tests.

| File | State |
|---|---|
| `__init__.py` | Empty. |
| `mmcif.py` | **Written, tried once.** Parses the histone H4 model: 103 CAs, pLDDT equal to CA B-factors, CRC64 matching. Missing: tests, the PDB reader, a check that it reads fragments and every archive model, confirmation of the strand type name. |
| `archive.py` | **Written, never run.** Streams the tar (`tarfile` mode `r|`), rejects non-file members and unexpected names, bounds decompression. |
| `geometry.py` | **Written, never run.** Integer rounding, centroid, scatter matrix, Jacobi eigen routine, principal frame, Horn superposition, RMSD, radius of gyration, reduction to k points and its deviation. |

Nothing else in the repository was changed. No lock, ledger, schema, stage, CLI, workflow, document or test was touched.

## What to do next, in order

1. Wait for `download.json` beside the archive. Then confirm its size against the server (above), compute its SHA-256 yourself, and read the tar to its end, decompressing every member: count members by format and version, check every CIF has its PDB twin and no name repeats. A throwaway script that does this with `archive.py` was written outside the repository and is lost with the session; it is about 30 lines.
2. Adopt the archive into `build/forge-cache/downloads/<sha256>` and pin it in `forge/downloads.lock.json`. Fill the `alphafold-db` ledger row from the facts above.
3. One exploratory pass parsing every CIF: count models, fragments, versions, secondary structure types, CA–CA distance outliers, sequence mismatches against UniProt 2026_04, proteins with no model, extents (to choose the int16 unit). Then decide the coverage reasons and what to do about B2.
4. Tests for `mmcif.py` and `geometry.py` on committed fixtures (two or three complete small models in both formats, with attribution).
5. Stages and checks, stitching, binary writers and readers, format documents, sample snapshot and its command, expected hashes in CI, the runner measurement, the full build on both machines, the mutations, the report.

## Left outside the repository's tracked files

- The three untracked modules above, and their `__pycache__` folder (ignored by git).
- In this session's temporary scratch folder, outside the repository and likely to be cleared: the histone H4 model in both formats, AlphaFold DB's README, changelog and download metadata, and the throwaway verification script. None is needed; each can be fetched again from the URLs above.
- No background process of this session is running. One background watcher (a loop waiting for `download.json`) was stopped at the pause. The download itself and the dev server on port 5173 belong to the orchestrator and were left alone.
- No cache entry was written. No download was made apart from the two small single model files and the three small FTP text files named above.

## What surprised me

- AlphaFold DB's file server refuses curl's default user agent with 403 and serves the Forge's. A B2 fetch of single files must send a user agent.
- The global pLDDT in the file (89.83) differs from the API's (89.81) for histone H4; the file's value is the mean of its own residues, as the changelog says v6 fixed.
- AlphaFold DB's licence page states CC BY 4.0 for commercial use too, but its own copyright line says 2022 and the model files say 2021.
