# Work order 2E: the atlas on real data

**Phase 2, step E.** Step 2D built the atlas release: a position for 20,324 of the 20,429 reviewed human proteins, a colour class, groups with labels, and a list of the 105 that have no position. The app still draws the 200 hand-placed proteins of Phase 1. This step makes the app read the atlas release and show it honestly. Steps 2B (structures), 2C (the knowledge graph) and 2F (publishing) follow.

## Goal

Open the app and see the real human proteome on the similarity map, with nothing on screen that claims more than the data supports: what a position means, which proteins are missing and why, where every value came from. Any protein can be found by name and reached from the keyboard. The hand-placed sample is gone from the repository.

## Read first

1. `CLAUDE.md`, including "Product rules that reach into code". All four rules apply to this step.
2. `docs/build/STATUS.md`, and `docs/build/reports/phase-2d.md`: the sections "For step 2E", "What the data taught us" and the file table.
3. `docs/formats/atlas-release-v1.md`, `docs/formats/points-v1.md`, `docs/data/reading-the-map.md`.
4. In `Documents/genomecanvas-2.0-plan.md`: sections 3.6 (the eight design rules), 4.5 (the command protocol) and 4.10 (the table of evidence kinds and "Stated limits").
5. The code you will change: `packages/query`, `packages/engine`, `packages/protocol`, `packages/ui`, `apps/web/src`, `apps/web/e2e`.

## Decisions already taken

Do not reopen these. If one turns out to be wrong, say why in the report.

1. **One release format.** The app reads `release/1` and nothing else. `release/0`, `points/0`, `protein-index/0` and the builder that wrote them (`forge.skeleton`, the version 0 encoder in `forge/src/forge/points.py`) are removed, with their tests. Nothing was ever published in the old format. `docs/formats/points-v0.md` stays as a record, marked retired at the top.
2. **Which release is read where.** Local development, CI, the browser tests, Lighthouse, the deploy workflow and pull request previews all use `atlas-sample`, which builds offline. It contains 200 real proteins, five of them without a position, and its manifest carries a notice that must stay on screen. A new command loads `atlas-full` into local R2 so the whole proteome can be seen and measured on this machine. Publishing `atlas-full` to a bucket is **not** part of this step: it cannot be tested until the owner has a Cloudflare account, and the full build must never become something a deploy waits for (UniProt replaces the pinned files every eight weeks).
3. **The release format is fixed.** Do not change what the Forge writes. If the app needs something the release lacks, leave it out and say exactly what is missing.
4. **Names come second.** The points file is all the first paint needs (184 KB). The index of names (3.2 MB, 519 KB gzipped), the groups and the unplaced list load after the map is on screen. Until the names arrive, no name is shown; never a wrong one, never a placeholder that looks like data.
5. **The search vectors are not read in this step.**

## What to build

### A. Read the atlas release (`packages/query`)

1. Parse `release/1` strictly: the formats `points/1`, `protein-index/1`, `groups/0` and `unplaced/0`, and the manifest fields the app shows (`row_count`, `placed_count`, `categories`, `limits`, `sample`, `sample_notice`, `sources`, and what it needs from `map`). A file is checked for length and SHA-256 before anything decodes it, as now.
2. `decodePoints` for version 1: a row whose x and y are both NaN has no position. A row where only one is NaN, or either is infinite, makes the file damaged.
3. Cross-check the files against each other and refuse the release if they disagree: the number of rows without a position equals `row_count` minus `placed_count`; those rows are exactly the rows the unplaced list names; a protein's `group` is null exactly when it has no position; the index's class for a row is the class in the points; index rows are in accession order.
4. Load in two stages as decided above. If the points arrive and a later file does not, the map stays up and the page says in plain words what is unavailable, with a way to try again.
5. Put the worked examples from `docs/formats/points-v1.md` into `packages/protocol/vectors/` and make both the TypeScript and the Python tests read them from there.

### B. Draw it (`packages/engine`, `packages/ui`)

1. A row without a position is not drawn, cannot be picked, and does not affect the fit to the window. The instance count equals `placed_count`. Nothing is ever drawn at the origin to stand for "unknown".
2. Ten colour classes, each with its own colour in both themes; no two classes share one. "Other" and "Not classified" are neutral, so they do not read as a kind of protein. Check the palette with a colour-vision simulation (protanopia, deuteranopia, tritanopia), computed, not judged by eye: report the closest pair in each theme and its distance. A refined palette is Phase 4's; this one must be defensible.
3. The whole map still draws in at most two draw calls.
4. Group labels on the map: each labelled group's name at its centre, largest groups first, a label left out when it would overlap one already placed, re-evaluated as the view zooms. A group without a label gets nothing. Keep this simple; collision-managed protein labels and the minimap are Phase 3's.

### C. The first commands (`packages/protocol`, `apps/web`)

Plan section 4.5 is the centre of the design, and this step lays its first stone.

1. Add the command type with its first member, `focus` on one entity, and a pure reducer `(state, command) → state` that runs without a browser.
2. **Every command is validated against the loaded release before it is applied.** An identifier that is not a well-formed entity identifier, or is not in this release, is rejected, the rejection is returned to the caller, and the reader is told in plain words. Version 1 applied whatever identifier arrived.
3. Clicking a point, choosing a search result, pressing a key and opening a link all produce the same command and take the same path. Nothing else changes what is focused.
4. The focused protein is in the address, so any state is a link, and the browser's Back undoes a focus.
5. A command says what, not how: the engine decides how the camera gets there. Under reduced motion it jumps.
6. Focusing a protein that has no position is valid: the camera does not move and the reader is told why it is not on the map.
7. Record the choices as a decision record.

### D. What the reader sees (`apps/web`)

Words on screen are about biology. No raw identifier of a class, a reason or a state reaches the screen: the release carries a label or a sentence for each.

1. **What this is.** A short line that is always visible: how many proteins are placed out of how many, and that they are placed by sequence similarity. Every number comes from the release, none is typed into the app.
2. **How far to trust it.** The manifest's `limits` sentences, shown where the map is shown, not behind a link to another page. With them: that positions are predicted, by which method, and the measured share of nearest neighbours the map keeps.
3. **The focused protein.** Gene symbol, name, accession with a link to its UniProt entry, length, class, and its group's label if it has one. Each value says what kind of thing it is, in words: position and group are predicted from a model's embeddings; name, class and group label rest on UniProt's curation; the class grouping is this project's own and has not been reviewed by a biologist. UniProt's annotation score is shown as what it is, how much is recorded about a protein and not how reliable it is. A group's label is described as an annotation unusually common in the group, not as what the group is. The visual language for the four kinds is Phase 4's; words are enough here.
4. **What is missing.** The count of proteins without a position is on screen, and opens the list: each with its reason sentence, and, where the release says so, that the same gene's other protein is on the map, as a way to go to it.
5. **A legend** of the ten classes with the number of placed proteins in each, counted from the data.
6. **Find a protein** by gene symbol, accession or name, operable from the keyboard alone, with results announced to a screen reader. Keep it simple: full search over synonyms, functions and diseases is Phase 4's. Measure it: the 95th percentile over a fixed list of at least 50 queries on the full data.
7. **The map as text.** The hidden table of every protein cannot hold 20,429 rows. Replace it with something a screen reader user can use: the groups as a table (name or "no name", size, the terms behind the name), the list of unplaced proteins, and the search. Report the number of DOM nodes on the full data.
8. **Attribution.** UniProt's licence requires it. Show each source's name, version and licence from the manifest's `sources`.
9. **The sample notice** stays on screen whenever the release says it is a sample.
10. A p-value or q-value stored as 0 is shown as "below 1e-300", never as 0.

### E. Delivery and housekeeping

1. `dev`, `check:e2e`, CI, Lighthouse, the deploy and preview workflows and the deploy check use `atlas-sample`. The workflows cannot be run without credentials; they must still pass `actionlint` and `corepack pnpm deploy:dry-run`.
2. `corepack pnpm dev:full` (or a name you prefer): build `atlas-full`, load it into local R2, serve the app reading it. It may download what `downloads.lock.json` names if the cache is empty.
3. A small set of browser tests that runs against `atlas-full` when it has been built locally, as its own command, not part of `check:all` or CI.
4. Update the Commands section of `CLAUDE.md`, the README, the first-deploy runbook where it names the sample release, and the repository map.

## Constraints

- First-load JavaScript stays inside the 150 KB budget. Each new runtime dependency needs its line of justification; prefer none.
- No change under `forge/` except the removals in decision 1 and the shared test vectors.
- Motion is off under reduced motion. Everything new is reachable and operable by keyboard, and the automated accessibility audit still passes.
- Never show a value the release does not contain, and never fill a gap with a guess.

## Not in scope

Structures, ribbons or anything three-dimensional; the dossier and Mol*; the knowledge graph; the Guide; "similar proteins" from the vectors; lasso selection, a minimap, other layouts or lenses; full search; a redesign of the shell; publishing or deploying anything.

## Done when

Give the command and the last lines of its output for each.

1. In a fresh clone: install, then `corepack pnpm check:all`, exit 0.
2. `git grep` finds no reader or writer of `release/0`, `points/0` or `protein-index/0` outside `docs/` and the reports.
3. On `atlas-sample`, a browser test shows the instance count equals the placed count (195, not 200) and the page states the five unplaced proteins with their reasons.
4. On `atlas-full`, on this machine: instances 20,324; draw calls at most 2; the frame time from `node scripts/measure.mjs`; the time from navigation to the first paint of the map and to names being available; the number of DOM nodes; the search's 95th percentile.
5. Find TP53: it is focused, the address changes, reloading the address restores the same state, Back undoes it.
6. Find titin (Q8WZ42): the page says it is not on the map and gives the release's reason.
7. An address that focuses an identifier not in the release is rejected in plain words, and nothing is focused.
8. The palette: the closest pair of classes under each simulated colour-vision deficiency, in each theme.
9. Sizes: first-load JavaScript, the engine chunk, and what the first paint downloads.
10. The automated accessibility audit passes; say what a keyboard-only reader can and cannot reach.
11. At least five mutations, each seen to fail and then restored. They must include: a row without a position drawn anyway; a row with one NaN coordinate accepted; a command with an unknown identifier applied; a group without a label given one; the index accepted in a different order from the points.
12. What the page looks like at 1440×900 and 375×812 in both themes, in words, with anything that looks wrong listed, not left out.
13. The tree is clean, the commits are small, and CI is green for your last pushed commit. Give its run ID.

## How to work

Decide and document; do not stop to ask. Where the data disagrees with the plan or with this order, the data wins: say what you found. If something needs the owner, mark that one item blocked, write the exact commands, and finish the rest.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: the group labels on the map (B4), then the full-data browser tests (E3). Do not cut anything in A, C or D.

## Report

Write `docs/build/reports/phase-2e.md` in the same format as the earlier reports, with a "What we learned" section, commit it, push, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`.
