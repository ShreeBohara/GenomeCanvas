# Work order: names on their own proteins, search by everyday names, and a data update that runs

**Round one, the data, from 2026-12-21.** The map, the protein pages and the pipeline work. A review of the whole project found four faults in what the data gives a reader, and each needs a change in the Forge. Any change to the Forge's source changes both editions' manifests, so the four are made together and the editions are recorded once. The map screen (`map-screen`) and then the protein page (`protein-page-design`) follow and build on this step.

## Goal

A reader who finds a region's name on the map finds that region's proteins under it. A reader who types HER2 gets ERBB2 and is told why. When UniProt publishes its next release, expected between January and early March 2027, the lead loads it with documented commands and no edits by hand. A download that stops partway continues, and a failed build leaves the last good one in place.

## What the review measured, at `4b42616`

**Names.** A name is drawn at its group's `centre`, the members' mean position (`packages/query/src/groups.ts`; `placeGroupLabels` in `apps/web/src/atlas-view.tsx`). A group shaped like a ring, or made of several islands, has its mean among somebody else's proteins. Take the 25 placed dots nearest each of the full edition's 117 names: 30 names have none of their own proteins there, 34 have five or fewer, and 66 have 20 or more. Protein kinase superfamily, Nucleolus, Helicase, WD repeat, ANK repeat and Nuclear hormone receptor family are among the 30. No test checks where a name is drawn. The lead also tried standing each name on the member that has the most of its own group among the 25 dots nearest that member: the worst name then has 14, and 114 names have 20 or more.

**Search.** It reads the gene symbol, the accession and the recommended name, and knows one other name, "p53", typed into the code (`packages/query/src/search.ts`). HER2, PD-L1, PD-1, OCT4 and MDR1 do not find their proteins. "TP5" lists TP53I11 above TP53. The pinned tables already hold the missing names: UniProt's gene synonyms (`gene_names`), UniProt's other full and short names (`proteins.alternative_names`), and HGNC's alias and previous symbols (`hgnc_genes`). Ignoring case and punctuation they come to about 105,000 names, and 3,775 of those belong to more than one protein. Written as plain JSON they took 1.7 MB, 584 KB gzipped; the names of up to 12 characters took 736 KB and 298 KB.

**Updates.** `forge lock refresh uniprot` pins UniProt's new files. Three pinned results are then out of date (`projection`, `similarity_map`, `alphafold_v6_supplement`), so every build refuses to start (`plan` in `forge/src/forge/pipeline/runner.py`). The command that would compute two of them again, `forge derive`, reads its tables from a complete full release, which can no longer be built (`_load_tables` in `derive.py`). The structure supplement has no command that pins it again. The UniProt version a reader sees is typed by hand in `forge/sources.yaml`, and nothing compares it with the files that were read. A failed build removes the last good tables before it writes its check report (`write_check_report_only` in `pipeline/manifest.py`).

**Downloads.** Branch `worktree-agent-a27df8ccb10b64c91` holds two unmerged commits, `06813e8` and `b53e3d7`, that carry out most of [`forge-fetch-short-read`](forge-fetch-short-read.md). The resume, the waits, the messages and the mirror are right and tested. Two faults remain in its `fetch.py`. `_copy` wraps the read and the write in one `try`, so a full disk is reported as a lost connection and tried again. A continued download never checks that the host still holds the same file.

## Read first

1. `AGENTS.md`, especially data honesty, determinism, "functions that touch the network or disk are separate from functions that compute", and one writer per checkout.
2. `PROJECT.md`, sections 1 to 4.
3. Decision records 12 (pinned derived results) and 15 (older editions stay readable). `docs/formats/groups-1.md`, `docs/formats/atlas-release-v1.md`, `docs/data/reading-the-map.md`.
4. The work order and report `region-names`, and the work order `forge-fetch-short-read`.
5. The Forge and release entries of `docs/commands.md`, and the code named above.

## Decisions already taken

- **The map does not move.** Positions and group membership stay pinned (decision 12), and in these editions every name keeps its words and its evidence.
- **Older editions stay readable** (decision 15). A changed file gets a new format version and its own document in `docs/formats/`. The reader keeps reading `groups/0` and `groups/1`.
- **The first map frame stays under 200,000 bytes.** It uses 190,994 today, manifest included. The other names live in a file of their own, fetched only when a reader uses search.
- **A shared name shows every protein that carries it.** The app never picks one silently.
- **Only the pinned sources.** No new source, and no list of nicknames typed into the app or the Forge. If the sources lack a famous name, report it.
- **The lock is the only judge** of a downloaded file.
- **How names look does not change here.** Size, weight, collisions and zoom levels belong to `map-screen`.

## What is open, for you to decide with evidence

- **Where a name stands.** The rule that picks the point, its ties, and how it stays identical on macOS and Linux. Whether a group made of separate islands needs more than one point. Whether `centre` stays in the file.
- **Which other names go in, and in what form.** Every name costs bytes, and long ones are rarely typed. Measure the options, and say what a reader cannot find as a result.
- **Ranking.** Comparing the name as typed before the name without its hyphens and spaces helps: as typed, "P-gp" belongs to ABCB1 alone, while without the hyphen it is the approved symbol PGP. "PD-1" as typed is carried by PDCD1 and RPL17, and "PD1" also by SPATA2 and SNCA. How many of the pinned sources give a name is another honest signal. Decide the order and write down its reason.
- **How an update finds its tables.** For example, `derive` could run the stages that need no pinned result.

## What to build

A. **The download.** Merge the branch into yours. Report a failed write as what it is, and do not retry it. Continue only the same file: send `If-Range` with the first answer's `ETag` or `Last-Modified`, and start again from zero when the host's file has changed. Test both. Write `docs/build/reports/forge-fetch-short-read.md`, as that work order asks. Then move the archive's address in the lock from `latest/` to `v6/`, after `HEAD` requests show the same size, date and `ETag` at both.

B. **A name stands on its own proteins.** The Forge writes each group's point, the reader checks it, and the map draws the name there. A build check stops a release in which a name is not among its own proteins, by a rule that also makes sense for the sample's small groups. A browser test fails if the app draws a name anywhere else.

C. **Search by everyday names.** The Forge writes the file of other names, with the source of each, as curated data. `packages/query` reads, checks and ranks it. The app fetches it when the reader first goes to the search field. Until it arrives, and if it fails, search works as it does today. A result found by another name says so in a reader's words, for example "also called HER2". Greek letters match their names, so "TNF-α" finds what "TNF-alpha" finds. Within a rank, a shorter symbol comes first. The typed p53 exception goes.

D. **A data update that runs.** From a lock that names new UniProt files, documented commands with no edits by hand lead to a complete full build, the sample cut again, and both inventories ready to record. They include a command that pins the structure supplement again, for the reviewed proteins the archive lacks. The version a reader sees is the version of the file that was read, and a disagreement stops the build. A failed build leaves the last good tables and release as they were. Write `docs/runbooks/uniprot-refresh.md`: the commands in order, how long each took, what is downloaded, what the lead looks at before recording, and the licence check that stops every build from 25 May 2027 (`MAX_CHECK_AGE_DAYS` in `forge/src/forge/ledger.py`).

E. **The ten closest by sequence summary.** The map keeps 53% of each protein's ten nearest neighbours. For p53 it keeps 3, and TP73, the second closest, is the 125th dot away. Write each placed protein's ten nearest by the full embeddings, with the similarity, in a file the app can read one protein at a time by byte range. The format document, the reader and tests only, no screen: the protein page step will show it.

F. **Both editions, once, at the end.** Build the sample and the full edition, say which files changed and why, and record both inventories. Append the two new digests to `REVIEWED_EDITIONS` in `apps/web/src/trail.ts` after checking that both steps of the walkthrough read the right evidence in each edition.

Never: move a protein or change a group's members; show another name without its source; make a build depend on the network; leave anything from a rehearsal in the repository.

## Constraints

- **Data.** `cp -cR <main checkout>/build ./build` gives you the caches and both built editions as an instant APFS clone. Never write into the main checkout or its `build/` folder. The disk has about 37 GB free, so delete your own rehearsal copies when you are done with them.
- **Ports.** Set the `GC_DEV_PORT` and `GC_PREVIEW_PORT` your starting prompt gives you for every server and browser test.
- **Downloads.** None of any size. `HEAD` requests are fine. The archive and the UniProt files are already in the cache.
- **This Mac is shared** with other projects' work. To save time, run `check` and `check:py` side by side, then `check:e2e`. Never run `check:py` and `check:e2e` at once in one checkout, because both rebuild the sample. The three parts passing on one commit count as `check:all`.
- **Two browser tests are sensitive to load.** `apps/web/e2e/commands.spec.ts`, lines 10 and 47, timed out on 21 December with a load of 74 to 93 on 11 cores, and passed with longer waits. If a browser test times out, note the load, run it again alone, and report both results. Do not raise a timeout in the repository to make it pass.

## Files

Yours: `forge/`, `tools/check_*.py`, `packages/query/`, `docs/formats/`, `docs/data/`, `docs/runbooks/uniprot-refresh.md`, `.github/workflows/forge-full.yml`, `docs/commands.md` except its "Deploys" entry, and in `apps/web/` only what search, the place of a name, the reviewed editions and their tests need. A decision record, if you need one, takes number 20.

The publishing step (`publish-by-hand`) runs at the same time in its own worktree. Leave its files alone: `README.md`, the other workflows, `docs/runbooks/first-deploy.md`, `infra/`, `docs/adr/README.md`, `docs/licensing.md`, `SECURITY.md`, `CONTRIBUTING.md` and `packages/ui/`. If you write a decision record, put its line for `docs/adr/README.md` in your report.

## Not in scope

How names look, the map screen, the protein page, the loupe, any new source (Open Targets, STRING, Reactome), and publishing the dataset.

## Done when

Give the command and the last lines of its output for each.

1. With your ports set, `corepack pnpm check:all` exits 0, and then so does `corepack pnpm e2e:full`.
2. For all 117 names, how many of the 25 placed dots nearest the name are its own, before and after, from a script that shares no code with your rule. Every name has at least 13, and at least 114 have 20 or more. Pictures of the whole map at 1440×900 and 375×812 in both themes, before and after, are under `docs/build/visuals/names-search-updates/`.
3. On the full edition, a table of at least 40 everyday names with the first result and the reason the reader sees. It includes HER2, PD-L1, PD-1, OCT4, MDR1, VEGF, TNF-alpha, CD20, Cx43, GLUT4, NRF2, tau, c-Myc, beta-actin, ZO-1, 5-HT2A, NaV1.7, hERG, E-cadherin and P-gp, whose first results are, in order, ERBB2, CD274, PDCD1, POU5F1, ABCB1, VEGFA, TNF, MS4A1, GJA1, SLC2A4, NFE2L2, MAPT, MYC, ACTB, TJP1, HTR2A, SCN9A, KCNH2, CDH1 and ABCB1. PSA, p38, p21 and HIF1 each list every protein that carries the name. The lead will also try names that are not listed here.
4. The size of the other-names file, raw and gzipped; proof that it is not requested before the reader uses search; the first map frame's bytes; and `apps/web/scripts/measure-search.ts` at or under 30 ms in its slowest case.
5. The update, rehearsed end to end on the full edition in a scratch copy with changed UniProt input, for example the pinned file with a few entries removed and one sequence altered. Show every command with its time and last lines, ending in a complete build. Show two stops as well: a version that disagrees, and a failed build whose earlier tables have the same hashes afterwards.
6. The tests for both download faults, and the demonstration the earlier work order asks for.
7. Two full builds into empty caches give the same bytes. Both inventories pass without `--record`. A link to each previous edition, `e32a941a…` (sample) and `c0f0aaaa…` (full), still opens.
8. At least eight mutations, each seen to fail a test and then restored. Among them: the name's point put back to the mean; a shared name that shows one protein; the other names shifted by one row; the file fetched when the page loads; the version check removed; a failed build that deletes the last good tables; a continued download that does not check the file; a failed write that is retried.
9. The tree is clean, the commits are small, and nothing is pushed.

## How to work

Decide and document; do not stop to ask. Where the data disagrees with this order, the data wins: say what you found. Commit on your own branch in your own worktree and do not push. The lead verifies your work, merges it into `v2` and pushes, which runs the Linux full build.

Work in the order A to F. If the step runs long, cut E first, then the command that pins the structure supplement again (write its steps in the runbook instead), and report `STATUS: PARTIAL`. Do not cut the place of a name, the search, or the change that lets an update start.

## Report

Write `docs/build/reports/names-search-updates.md` in the format of the earlier reports, with a section on what was learned, commit it, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
