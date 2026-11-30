# Work order 2B: structures

> **Paused on 2026-11-29, during design.** Before starting, read [`../reports/phase-2b-paused.md`](../reports/phase-2b-paused.md): the facts established and the design decisions taken so far. The unfinished modules are saved as [`../wip/phase-2b-structures.patch`](../wip/phase-2b-structures.patch). `PROJECT.md` section 11 says where the archive is and what is known of it. The working agreement this order calls `CLAUDE.md` is now `AGENTS.md`, and the state it calls `docs/build/STATUS.md` is now `PROJECT.md`.

**Phase 2, step B.** The Forge knows every reviewed human protein (step 2A) and where it sits on the similarity map (step 2D), and the app shows that map (step 2E). It knows nothing yet about any protein's shape. This step reads the AlphaFold DB predictions for the human proteome and turns them into checked tables and compact backbone files. Phase 3's engine will draw those backbones; nothing in the app changes here. Steps 2C (the knowledge graph) and 2F (assembling and publishing the release) follow.

## Goal

For every reviewed human protein, either a predicted structure that has been checked against the protein it claims to be, or a recorded reason why there is none. From those structures: per-residue confidence and secondary structure as tables, and each protein's backbone at three levels of detail in a documented binary format, built byte-identically on macOS and on Linux.

Version 1 drew an invented helix for BRCA2 and ATM when their downloads failed. The point of this step is that every backbone is a real prediction, every gap says why, and anything approximate is labelled as approximate.

## Read first

1. `CLAUDE.md`. Rules 6 and 7 are the ones this step lives by, and "Determinism" under the engineering conventions.
2. `docs/build/STATUS.md`, and the reports `docs/build/reports/phase-2a.md` and `phase-2d.md`: their "What the data taught us" sections, and in 2D how results that differ between machines were handled.
3. In `Documents/genomecanvas-2.0-plan.md`: section 4.4 (the sources table, "Four known holes", the release table), section 4.7, section 4.10, and Phase 2 in section 5.
4. Decision records 8 and 12, `docs/data/dictionary.md`, `docs/formats/`.
5. The frame in `forge/src/forge/pipeline/` and the stages in `forge/src/forge/atlas/`. New stages plug into the frame; do not build a second one.

## What is already on this machine

The archive `UP000005640_9606_HUMAN_v6.tar` has been downloaded from `https://ftp.ebi.ac.uk/pub/databases/alphafold/latest/` into `build/forge-cache/incoming/afdb-human-v6/` (ignored by git). The server reported 5,177,506,304 bytes. It was fetched over several resumed connections, so treat it as unverified: confirm the size against the server, compute its SHA-256 yourself, and check that the tar reads to its end without error before you pin it. Then adopt it into the download cache; do not download it a second time. Its members are `AF-<accession>-F<n>-model_v6.cif.gz` and the same in `.pdb.gz`, all in one flat folder.

It is untrusted input like any download: never extract it into the repository, read members as streams, and reject a member whose name is not of that form.

## What to build

### A. The source

1. Pin the archive in `forge/downloads.lock.json` like every other download, under the `alphafold-db` ledger row. Read AlphaFold DB's licence and citation requirements from its own pages and record them in the ledger; do not copy them from the plan.
2. Find out which UniProt release the models were built against, from the files themselves and from AlphaFold DB's documentation, and record it.
3. Say how the full build gets the archive on a GitHub runner: measure the download there, and if it is too slow or too large for the free runner, say so with numbers and propose what to do. The full build must stay runnable by someone who is not on this machine.

### B. Every protein accounted for

1. A table with exactly one row per reviewed protein saying what it has: one model, a set of fragments, or nothing, with a reason code and a sentence a reader can be shown. Step 2A found 152 proteins with no AlphaFold DB link in UniProt; find out what is actually in the archive and what is not, and why. The archive is built from the reference proteome, which may mean one protein per gene, as UniProt's embeddings were; if so there are more gaps than 152.
2. **Measure the gap before deciding.** If reviewed proteins that UniProt links to AlphaFold DB are missing from the archive, they may exist as single files. If they are few (some hundreds at most), fetch them one by one from AlphaFold DB's file server, pin each by SHA-256, and count them. If that cannot be done cleanly, record them as missing with the reason and leave the fetch as a follow-up. Either way the report says how many proteins have a structure and how many do not, by reason.
3. **Each model is checked against the protein it is filed under.** The model files carry the sequence they were predicted from and its checksum. Compare with the sequence of UniProt 2026_04 from step 2A. Identical, or different and how: length, substitutions, where. A model of a different sequence is kept and marked, never silently used as if it matched, and never silently dropped. Report the count.
4. The 216 proteins over 2,700 residues come as overlapping fragments. Record every fragment and the residues it covers; check the windows are what AlphaFold DB documents (and say what you found if they are not).

### C. What is read from each model

1. The alpha-carbon position of every residue, the per-residue confidence (pLDDT), and the secondary structure the file states. Say which of the file's records each comes from, and reduce secondary structure to a small set of states by a written mapping.
2. Choose which of the two formats to parse and say why. Whichever you choose, **parse a sample of models in both formats and show they agree** on coordinates, confidence and sequence. A parser that has only ever been compared with itself has not been tested.
3. Checks that would catch a misread file: one alpha-carbon per residue and as many as the sequence is long; confidence within 0 to 100; the mean of the per-residue confidences you read equal to the mean the file states for itself; consecutive alpha-carbons a plausible distance apart, with the outliers counted and looked at, not hidden by a wide tolerance.
4. Tables: one row per model (which protein, which fragment, residues covered, mean confidence and its distribution over AlphaFold's four bands, secondary-structure composition, radius of gyration, the sequence comparison), and per-residue confidence and secondary structure. Keep coordinates out of the tables; they go in the backbone files.

### D. Long proteins

A protein in fragments has no single predicted shape. For the map it still needs one glyph.

1. Stitch consecutive fragments by superposing them on the residues they share, and build one approximate trace for the whole protein.
2. **Measure how approximate it is**: at every junction, how well the shared residues agree after superposition, and how that relates to their confidence. Report the distribution, and the worst cases by name.
3. A stitched trace is marked as stitched everywhere it goes, with its measured error, and the individual fragments stay available unchanged. A reader of the release must be able to tell "predicted as one piece" from "assembled from dozens of overlapping predictions".
4. If a stitched trace is too poor to show by a rule you state, the protein has no whole-protein glyph, and says so. Do not draw something for the sake of having something.

### E. Backbone files at three levels of detail

Plan section 4.4 measured the sizes this is aiming for: about 112 bytes per protein at the coarsest level, about 448 at the middle one, about 7 bytes per residue for the full alpha-carbon trace.

1. **Coarse (16 points) and middle (64 points)** per protein, for drawing thousands at once: a reduction of the alpha-carbon trace that keeps the overall shape, each point carrying a confidence. State the method, and **measure what it loses**: how far the reduced trace is from the real one, relative to the protein's size, across the whole proteome. Proteins shorter than the number of points need a rule; state it.
2. **Full**: every alpha-carbon with its confidence, fetched one protein at a time.
3. A fixed frame for each protein so that glyphs can be instanced: centred, with a deterministic orientation. Say how it is chosen and how ties and sign ambiguities are broken.
4. A written binary specification in `docs/formats/` with a worked example, as the points and vectors formats have, and the worked example as a shared test vector.
5. **A reader must be able to verify what it fetched.** Whole files are checked by hash as now. If the full traces are one large file read by byte range, each protein's record needs its own check, and the specification says how.
6. Files share the release's one row order where they are per protein. A protein without a structure has a recorded absence in each file, in the way the points file records a protein without a position. Never zeros that look like coordinates.
7. Write these as a structures release folder under `build/release/` with its own small manifest: sources and licences, the models' version, counts by status, the measured losses from E1 and D2, and `kind: "predicted"`. **Do not add them to the atlas release and do not change the app.** Step 2F assembles the parts into one release.

### F. Determinism

This is the hard part of the step, and step 2D shows why.

1. Everything in D and E involves floating-point geometry: superposition, principal axes, resampling, quantisation. Library linear algebra gives results that differ in the last bits between macOS and Linux, and after rounding to integers that becomes different bytes.
2. The backbone files are far too large to pin and commit as step 2D's map was. So the computation itself must give the same bytes everywhere. Design for it deliberately: say which operations you rely on being identical across platforms and why, and avoid the ones that are not.
3. **Prove it on every CI run, not once.** Commit the expected SHA-256 of each file the sample build writes, as built on macOS, and have CI on Linux fail if its build differs. Then show the full build's files are identical on this machine and on the GitHub runner, as steps 2A and 2D did.
4. If some result cannot be made identical, say exactly which, measure how far apart the two platforms are, and propose what to do. Do not quietly loosen the comparison.

### G. The sample profile, CI and documents

1. Extend the 200-protein sample with a committed snapshot of those proteins' models, cut from the archive by a command, so CI builds everything offline. The sample contains titin and two other proteins that come as dozens of fragments each, so whole files will not fit: decide what the snapshot keeps, keep it the same shape the real reader reads, and say how large it is. More than about 10 MB committed needs a better idea, not a bigger repository.
2. Commit two or three complete, unmodified model files of small proteins as fixtures, with their attribution, so the reader is tested on the real thing.
3. The full-build workflow builds the structures too and keeps the release folder as an artifact, if A3 allows.
4. Data checks as code for everything in B, C, D and E. Update the data dictionary, the README, the Commands section of `CLAUDE.md`, the repository map and the ledger. Record the decisions (format parsed, stitching, the frame, the determinism approach) as a decision record.

## Constraints

- **Downloads in this step:** the archive that is already here, and single model files from AlphaFold DB if B2 calls for them, under 200 MB in total. Nothing else.
- No GPU, no model inference, no structure prediction. No tool installed outside the project; if something you want is not installable with `uv`, do without it and say so.
- Peak memory under 4 GB and the archive read as a stream. Say how long the full structures stage takes on this machine and on the runner.
- This step does not touch `apps/` or `packages/`, apart from shared test vectors and format documents.
- Never a coordinate, a confidence or a secondary structure that was not read from a model. Never a structure for a protein that has none.

## Not in scope

Predicted aligned error; AlphaMissense; structural neighbours (Foldseek); domain segmentation; a mirror of the full model files; isoform models; all-atom or side-chain data; anything drawn in the app; publishing.

## Done when

Give the command and the last lines of its output for each.

1. In a fresh clone: install, then `corepack pnpm check:all`, exit 0, with the sample's structures built offline as part of it.
2. The archive: size confirmed against the server, SHA-256, a clean read to the end, the count of members by kind, the UniProt release the models were built from, and the licence as read from AlphaFold DB.
3. Coverage: of 20,429 proteins, how many have one model, how many have fragments, how many have none, by reason; and what was done about B2.
4. The sequence comparison: how many models match their protein exactly, how many do not, and the kinds of difference, with examples by name.
5. The two formats agree on a stated sample of models; the numbers compared and the largest difference.
6. The geometry checks: counts, and what the outliers turned out to be.
7. Long proteins: how many, how many fragments, the junction agreement distribution, the worst cases, and how many get a stitched glyph.
8. The loss of the coarse and middle levels across the proteome, with the method.
9. Every file of the full structures release with its size, against the plan's figures.
10. Determinism: two sample builds byte-identical; the committed expected hashes checked in CI on Linux, with the run ID; the full build byte-identical on this machine and the runner, with the hashes and the run ID, or exactly what differs.
11. Time and peak memory of the full structures stage, here and on the runner.
12. At least five mutations, each seen to fail and then restored. They must include: a model filed under the wrong protein accepted; a protein without a model given coordinates; a stitched trace not marked as stitched; a quantisation that rounds differently; a fragment window misread by one residue.
13. The format documents, the dictionary, the decision record and the ledger are written.
14. The tree is clean, the commits are small, and CI is green for your last pushed commit. Give its run ID.

## How to work

Decide and document; do not stop to ask. Where the data disagrees with the plan or with this order, the data wins: say what you found. If something needs the owner, mark that one item blocked, write the exact commands, and finish the rest.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: the middle level of detail (E1's 64 points), then stitching (D), leaving long proteins with fragments only and no whole-protein glyph, recorded as such. Do not cut B, C or F.

## Report

Write `docs/build/reports/phase-2b.md` in the same format as the earlier reports, with a "What the data taught us" section, commit it, push, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many of the 14 exit criteria passed.
