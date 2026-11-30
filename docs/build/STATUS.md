# Build status

Maintained by the orchestrating session. Build sessions read this and do not edit it.

**Plan:** [`Documents/genomecanvas-2.0-plan.md`](../../Documents/genomecanvas-2.0-plan.md) · **Branch:** `v2` · **Pull request:** #5 (draft) · **v1:** tag `v1.0.0`, branch `legacy`

## Where things stand

| Step | What | Work order | Status | Verified by orchestrator |
|---|---|---|---|---|
| 1A | Repository reset, toolchain, CI definition | [`briefs/phase-1a.md`](briefs/phase-1a.md) | **Done** ([report](reports/phase-1a.md)) | Yes, 2026-11-25 |
| 1B | Walking skeleton, local end to end | [`briefs/phase-1b.md`](briefs/phase-1b.md) | **Done** ([report](reports/phase-1b.md)) | Yes, 2026-11-25 |
| 1C | Data path through R2, infrastructure as code, delivery | [`briefs/phase-1c.md`](briefs/phase-1c.md) | **Done** ([report](reports/phase-1c.md)) | Yes, 2026-11-25 |
| — | **First deployment** | [`runbooks/first-deploy.md`](../runbooks/first-deploy.md) | **Waiting on the owner** | — |
| 2A | The Forge: pipeline frame, data model, identity, UniProt | [`briefs/phase-2a.md`](briefs/phase-2a.md) | **Done** ([report](reports/phase-2a.md)) | Yes, 2026-11-25 |
| 2D | Embeddings, the similarity map and how far to trust it, atlas files | [`briefs/phase-2d.md`](briefs/phase-2d.md) | **Done** ([report](reports/phase-2d.md)) | Yes, 2026-11-29 |
| 2E | The atlas on real data: the app reads the atlas release | [`briefs/phase-2e.md`](briefs/phase-2e.md) | **Done** ([report](reports/phase-2e.md)) | Yes, 2026-11-29 |
| — | **Publish the full atlas** to the bucket and point deployments at it | not written yet | Waiting on the first deployment: it cannot be tested without the owner's account. Until then a deployed site shows the 200-protein sample and says so | — |
| 2B | Structures: AlphaFold DB models checked against their proteins, backbone files at three levels of detail | [`briefs/phase-2b.md`](briefs/phase-2b.md) | Next: starts when the archive download finishes | — |
| 2C | Knowledge graph: Open Targets, STRING, Reactome; genome layout | not written yet | Cleared to download; waiting | — |
| 2F | Release assembly and publishing | not written yet | Waiting | — |
| 3 | The Atlas engine | — | Not started | — |
| 4 | Product and design system | — | Not started | — |
| 5 | Trails and stories; soft launch | — | Not started | — |
| 6 | The Guide and its evals | — | Not started | — |
| 7 | Lenses | — | Not started | — |
| 8 | Machine learning | — | Not started | — |
| 9 | Open platform | — | Not started | — |
| 10 | Harden, launch, publish | — | Not started | — |

**Phase 1 is built and verified, and is not closed.** Its exit criterion is a live address, and that needs the owner's Cloudflare account. Until the two secrets exist, the deploy and preview jobs skip.

## Verification record

### 2E, verified 2026-11-29

Run by the orchestrator in a fresh clone of `v2`, first at `3c9f8d1` and again at `98ca675` after the fixes below, separately from the build session's own runs.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0 at `98ca675`. 344 TypeScript tests, 220 Python tests, 45 browser tests; 57 of 57 data checks; first-load JavaScript 107.9 KB |
| The hand-placed sample is gone | No reader or writer of `release/0`, `points/0` or `protein-index/0` remains; the app refuses those formats |
| The data files | My own full build's five data files are byte-identical to step 2D's. Only the manifest differs, by the code fingerprint, because Forge files were removed |
| Browser tests on the whole proteome (`e2e:full`, local only) | 8 passed, twice. 20,324 points in 1 draw call. Map painted 94 ms after navigation and names ready at 124 ms on the second run; my first run was several times slower because another program was using the processor |
| Frame time on the real GPU, 20,324 points, 1440 by 900 at 2x | Median frame 16.7 ms, which is the display's refresh; 5.3 ms of it drawing and waiting for the GPU. The build session measured 6.8 ms |
| **Is each protein where the data says, under its own name?** Forty proteins (the first row, the last row, TP53 and 37 at random) focused by address in a browser | All forty land at the same offset from the centre of the canvas, to a hundredth of a pixel, under the gene symbol the index gives that row; hovering that spot names the same protein, forty of forty |
| **Does the page say only what the release says?** Every list open, the text compared with the release files by my own script | The legend's ten counts equal my own count from the points file and sum to 20,324; all 105 unplaced proteins are listed, each with its reason sentence; 135 groups, 8 of them shown as having no name; all four limit sentences; 53% from the manifest's 0.532; no class, reason or term identifier anywhere on screen |
| Fourteen addresses | TP53 is focused. Titin is "not on the map", with the release's reason, and the camera stays. A gene's second protein (ARF, from CDKN2A) offers its placed partner. Lower case, a trailing space, a gene symbol, a GO identifier, an empty value and markup are each refused in plain words; the markup is shown as text and runs nothing |
| What I saw | The whole map at 1440 by 900 in both themes and at 375 by 812: recognisable families under their names (olfactory receptors, keratins, zinc fingers, T cell receptors), the trust panel, the legend. The light theme is heavy at the whole-map zoom and a phone shows a dense blob, as the report says; both belong to Phases 3 and 4 |
| **Twelve faults of my own**, none of them among the build session's ten | Ten caught at the first attempt: all five in the cross-checks between files, each by its own test, and five of seven in the page and the engine (a legend that counts unplaced proteins, names that never arrive leaving no message, the sources left off, the sample notice hidden, a protein without a position sending the camera to the origin). The two that passed are the first finding below |
| CI on GitHub | 17 checks passing, none failing, 3 skipped as designed, for `98ca675` |

**What verification found, all fixed by the build session in `a433fc4..f3b87ca` and checked again by me:**

1. Two numbers could be typed into the page without any test noticing: the share of neighbours kept, because the sample and the full release carry the same figure, and the opening counts, because the browser tests run on the sample whose counts I had typed. The session added tests that show the page a release unlike any real one. I replayed both faults and a third; all three now fail.
2. The find box did not put a protein first when its whole name was the query: "insulin" listed INS fifth. It now lists INS, HTT (huntingtin), LEP (leptin) and RHO (rhodopsin) first.
3. In a tab that was in the background when it opened, names never loaded until the tab was shown, so a shared link was not ready when its reader arrived. A hidden page now loads them at once.
4. Three type casts that stepped around the accession type are gone, and two wordings were corrected. One was instructive: the test for "not in this release" used P99999, which is human cytochrome c and is in the full release.

Not verified by me: the search timing (2.4 ms at the 95th percentile, the build session's figure) and the colour-vision numbers behind the palette, which I read but did not recompute.

### 2D, verified 2026-11-29

Run by the orchestrator in a fresh clone of `v2` at `600be83`, separately from the build session's own run. Every recomputation below used the release files and UniProt's own embeddings file, with code that shares nothing with the Forge.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0. 265 TypeScript tests, 246 Python tests, 20 browser tests; the sample profile built offline with 57 of 57 data checks passing; first-load JavaScript 99.6 KB |
| A full build of my own | 20,429 proteins, 57 of 57 checks, 60.7 s, 2.04 GB peak |
| **Reproducibility across machines** | All six files of my macOS `atlas-full` are byte-identical to the artifact GitHub's Linux runner produced in run 46341880810, and their hashes are the ones in the report |
| The points file, decoded by my own reader | 20,429 rows in 183,877 bytes (16 + 9 per row); exactly 105 rows with no position; none half-placed, none infinite. The rows without a position are exactly the 105 in the unplaced list and exactly the rows without a search vector; titin, mucin-16 and mucin-3B are among them. None of the 105 has a vector in UniProt's file |
| **Cost of compression**, recomputed on 2,000 random proteins against exact cosine neighbours on the original 1,024 values | 0.9245 of the ten nearest kept by the one-byte vectors. The report says 0.9233 over all proteins |
| **Neighbours kept on the map**, same 2,000 | 0.5407. The report says 0.5320 over all |
| **Function transfer, molecular function**, re-implemented from the protocol's description | 10,641 proteins and 4,149 terms; F-max 0.344 at precision 0.364, recall 0.326, threshold 0.21; naive baseline 0.091. Every figure equals the report's |
| **Label statistics**, recomputed from the published counts with my own hypergeometric tail and Benjamini-Hochberg | 100,219 tests; every p-value agrees to within one part in ten billion; every q-value agrees exactly; 13,085 significant; 127 of 135 groups labelled (68 keyword, 38 family, 21 GO); 2,401 proteins in the eight unlabelled groups. All equal the report's |
| Four rows of the family table, recomputed from the tables | Olfactory receptors, protein kinases, C2H2 zinc fingers and histones: counts, number of groups, largest group and its share all equal the report's. One rounding slip in the report: the zinc-finger group's purity is 358 of 383, which is 93%, not 94% |
| The visitor page `docs/data/reading-the-map.md`, read against the numbers | Accurate. "About two thirds of that advantage comes from close relatives" is 66% for molecular function and 63% for biological process; "about half of the ten closest neighbours" is 0.53 |
| **Five faults of my own**, none of them tried by the build session | All caught. One changed bit in the pinned map: the build stops before any stage runs. A protein without an embedding given a made-up position, which is version 1's failure: the check "placed exactly when embedded" fails and no release is written. Unplaced proteins written at the origin, the index of names in a different order from the points, and "not classified" merged into "other": each fails a test |
| CI on GitHub | 17 checks passing, none failing, 3 skipped as designed, for `600be83` |

What the faults showed: the last three are caught by tests that run on the sample, and not by the build. The build checks its tables and never reads back the release files it writes, so a writer fault that appeared only on the full data would pass. Reading the release back belongs in step 2F and is in the follow-ups.

Judgements in this step that are documented but are not mine to settle: the colour rule (ten classes from UniProt keywords), the rule that a label must be carried by a fifth of its group, and the group granularity (135 groups, chosen for readability). All three wait for a biologist.

### 2A, verified 2026-11-25

Run by the orchestrator in a fresh clone of `v2` at `aad602c`, separately from the build session's own run.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0. 265 TypeScript tests, 201 Python tests, 20 browser tests; the sample profile built offline with 43 of 43 data checks passing |
| A full build of my own, from an empty stage cache | 20,429 proteins, 43 of 43 checks, 54.5 s, 1.56 GB peak |
| **Reproducibility across machines** | All 16 files of my macOS build are byte-identical to the build session's, and to the artifact GitHub's Linux runner produced in run 45701288965 |
| **Five proteins compared field by field with UniProt's JSON API**, a different serialisation from the XML the pipeline parses | 60 of 60 fields agree: length, mass, gene symbol, genes encoding it, sequence hash, annotation score, and counts of GO annotations, keywords, variants, domains, modified residues and all features. The five were TP53, BRCA2, titin, the 2-residue TRDD1 and histone H4 (14 genes) |
| Four corruptions of the input data that the build session had not tried | All caught by the check written for them: a human protein relabelled as mouse, a malformed GO identifier, an entry shipped twice, a variant whose stated original residue is not in the sequence |
| The two licences, read directly | UniProt's page states CC BY 4.0; HGNC's states CC0 |
| CI on GitHub | 17 checks passing, none failing, 3 skipped as designed |

A note on my own method: my first run of the four corruptions reported "all checks passed", which would have meant the checks were useless. The fault was in my test setup, which built from an untouched copy. Four passes on corrupted data was implausible, so I looked, fixed the setup, and all four were then caught. A passing result is not evidence until the test has been seen to fail.

### 1C, verified 2026-11-25

Run by the orchestrator in a fresh clone of `v2` at `aa133b8`, separately from the build session's own run.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0. 265 TypeScript tests, 116 Python tests, 20 browser tests; first-load JavaScript 99.6 KB |
| The release route, probed on a live local server | A 16-byte range and an 8-byte suffix range match the file on disk; a range past the end is `416`; the manifest is `no-cache` and the hashed file `immutable`; a matching `If-None-Match` is `304`; seven climbing or malformed paths are each a JSON `404`; `POST` is `405` |
| Six mutations the build session had not tried | All caught: suffix ranges returning the wrong end (2 tests failed), never answering `304` (2), accepting any method (1), capital letters in names (1), overwriting a hashed file that differs (1), accepting the wrong manifest after a deploy (1) |
| OpenTofu | `fmt -check` clean; both modules validate; a deliberately broken resource fails validation |
| Workflows, read line by line | Secrets reach shells only through environment variables; previews use `pull_request`; only the comment job can write to a pull request; every action is pinned to a commit |
| CI on GitHub | 17 checks passing, none failing, 3 skipped (deploy, preview, comment) as designed |
| The runbook | Read in full. One sentence corrected: it said the orchestrator merges into `main`; nothing is merged there without the owner |

Not verifiable without an account: the deploy itself, and whether the two token permission sets in the runbook are sufficient.

### 1B, verified 2026-11-25

Fresh clone at `7e7db18`: `check:all` exit 0 (131 TypeScript, 81 Python, 11 browser tests); two builds of the sample release byte-identical and matching the reported hashes; five further mutations all caught; the app checked by hand at 1,440 and 375 pixels in both themes; CI green.

### 1A, verified 2026-11-25

Fresh clone at `9b234d1`: install and both check suites exit 0; `actionlint` clean; four further mutations all caught; `LICENSE` identical to apache.org; one local folder path removed from the report before the first push.

## Measured so far

| What | Value | Where |
|---|---|---|
| First-load JavaScript for the shell | 107.9 KB gzip, against a 150 KB budget (99.6 KB before the atlas panel) | 2E report and my own run |
| Engine chunk (three.js and the atlas) | 133.2 KB gzip | 2E report |
| Worker bundle | 20.05 KiB gzip | 1C report |
| The real map, 20,324 points | 1 draw call; frame time capped at the display's 16.7 ms; 5.3 to 6.8 ms draw plus GPU wait | 2E report and my own run. Points, not ribbons |
| First paint of the whole proteome, served locally | Map painted in about 0.1 s and names ready 30 ms later. On a simulated slow 4G line 6.0 s and 23 s, uncompressed; the first paint downloads 411 KB when compressed | 2E report; local figures repeated by me. The deployed figures will differ |
| The page with the whole proteome loaded | 233 DOM nodes; 1,684 with the groups table and the unplaced list open | 2E report and my own count |
| Lighthouse in CI, under software rendering | Performance 72 to 75; accessibility 100; best practices 100; SEO 91 | 2E report. It was 74 to 79 for the skeleton; 85 to 87 on a real GPU then |

| Full build of the UniProt tables | 20,429 proteins, 14 tables, 54.6 MB; 54.5 s and 1.56 GB peak on this machine; 87 to 95 s on a free GitHub runner, downloads included | 2A report and my own run |
| Full build with the map | 21 tables, 62.3 MB, 57 data checks; 60.7 s and 2.04 GB peak on this machine | 2D report and my own run |
| The atlas release for the whole proteome | Points 183,877 bytes (160,631 gzipped); index of names 3,248,445 (518,646 gzipped); search vectors 5,232,396; groups 131,739; unplaced list 28,538; manifest 19,065 | 2D report; sizes and hashes confirmed |
| The similarity map | 20,324 of 20,429 proteins placed; 0.53 of ten nearest neighbours kept; 135 groups, 127 labelled | 2D report; recomputed |

## What step 2D established

Verified by the orchestrator on 2026-11-29 unless marked otherwise.

- **105 reviewed proteins have no UniProt embedding, not 3.** Three are over 12,000 residues; 102 are outside UniProt's one-protein-per-gene set, most of them a gene's second protein. They are not placed on the similarity map, and each is listed with its reason. The plan's figure was wrong.
- **The map is t-SNE, not UMAP.** On these vectors t-SNE at perplexity 50 kept neighbourhoods better than the UMAP settings tried (the build session's comparison table; I checked the chosen map, not the alternatives). The plan assumed UMAP.
- **The map keeps about half of each protein's ten nearest neighbours.** It is a picture of neighbourhoods and nothing more; distances between far-apart groups mean nothing, and the app must say so.
- **Search vectors:** 256 values at one byte each keep 92% of each protein's ten nearest neighbours, in 5.2 MB.
- **Neighbours do carry function.** Guessing a protein's molecular function from its ten nearest neighbours scores 0.344 against 0.091 for a guess that ignores the protein; 0.224 against 0.047 for biological process; 0.524 against 0.322 for cell location. About two thirds of the advantage comes from members of the same family (0.177 for molecular function when they are excluded; that figure is the build session's). This is a sanity check on the map, not a claim to predict function, and it is not comparable with CAFA results.
- **A layout computed with floating-point libraries is not identical across machines, so it is pinned.** It is computed once by an explicit command, committed with its provenance, and only read by the build (decision record 12). The build refuses a pinned map that does not match the vectors it was computed from.
- **The whole proteome's points are 183,877 bytes**, inside the 200 KB first-paint target.

## Follow-ups noted during verification

Small, none blocking. Each belongs to the step named.

| What | When |
|---|---|
| The release route sets `Content-Length` from the first bucket read; if the manifest is replaced between its two reads the length can be one version stale. Take it from the second read. | The publishing step below, when the route is next touched |
| The upload command reads a whole object to learn whether it exists. Move to R2's S3 `HEAD` before uploading gigabytes. | The publishing step below |
| Preview releases under `pr-<number>/` are never cleaned up. Add a lifecycle rule. | The publishing step below |
| Cache hashed release files with the Workers Cache API. | Phase 10 |
| The light theme's orange and vermillion categories are the closest pair; check with a colour-vision simulator. | Phase 4 |
| The proposed mapping from UniProt's 23 evidence codes to measured, curated and predicted needs a biologist's review (`docs/data/dictionary.md`, last section). | Before launch |
| When UniProt publishes its next release, the full build stops until the lock is refreshed. That is by design; the sample build and CI are unaffected. | When it happens |
| 152 proteins have no AlphaFold DB link in UniProt, titin among them. Step 2B must not assume one model per protein. | 2B |
| Join Open Targets on the crosswalk's Ensembl gene, never on UniProt's raw cross-references, which include alternative-haplotype genes. | 2C |
| The build never reads back the atlas files it writes; three writer faults were caught only by tests on the sample. Decode the written release and compare it with the tables as a build check. | 2F |
| The release has no field saying which kind each index value is (curated, predicted), no plain sentence for the layout method, and no short name per source, so the app types those words itself. Put them in the release. | 2F |
| Locally nothing is compressed: the index of names is 3.2 MB as served and 519 KB gzipped. Check `Content-Encoding` on the deployed `/release/` route, and store or serve compressed if it is not. | The publishing step below |
| The sample has no protein whose gene has a second, placed protein, and no label q-value stored as 0, so CI never shows either in a browser. Add both to the sample's selection rule. | 2F, when the sample is next selected |
| Points do not shrink at the whole-map zoom: heavy in the light theme, a dense blob on a phone. The panel cannot be collapsed on a phone. | Phase 3 |
| Find ranks only exact matches well: "p53" lists TP53 second, "actin" and "keratin" list by accession. Three groups are named "Signal". The four evidence kinds are words only. | Phase 4 |
| There is no command to drop a focus (Back does it), and no skip link to the map. | Phase 5 |
| The 105 unplaced proteins could be embedded from UniProt's Swiss-Prot embeddings file (1.3 GB), or by running the model. Until then they stay unplaced and say why. | Phase 8, or earlier if the download fits the owner's allowance |
| The function-transfer score does not propagate annotations up the GO hierarchy, so it is not comparable with CAFA. Pin the ontology and report it the standard way. | Phase 8 |
| Two slips in reports, neither affecting data: 2D's family table gives the zinc-finger group's purity as 94% where it is 93%, and 2A counts 15 tables where the release had 14 (21 now). | When a report is next touched |

## Decisions taken on the owner's behalf

| Decision | Choice | Status |
|---|---|---|
| Licence | Apache-2.0 for code, CC BY 4.0 for the dataset | **Confirmed by the owner** on 2026-11-25 |
| Framework and host | React with Vite and TanStack Router, on Cloudflare, as one Worker with static assets | Assumed; not yet confirmed in words |
| 3D engine | three.js on WebGL 2, instanced only; WebGPU deferred until measured | Assumed |
| Pipeline orchestration | Plain typed stages with a content-addressed cache; no orchestrator until the stage count or scheduling needs justify one | Recorded in decision record 8 (amended in 2A), with four conditions that would reverse it |
| Tool versions | pnpm 10, Vitest 4, wrangler 4.86: each behind its current release, because this machine runs Node 20.19 | Assumed |
| `RESUME_DOSSIER.md` and the `.docx` | Left where they are | Waiting on owner |

## Waiting on the owner

| What | Needed by | Why it cannot be done for them |
|---|---|---|
| **The first deployment:** a Cloudflare account, two buckets, one API token, two repository secrets. Steps are in [`runbooks/first-deploy.md`](../runbooks/first-deploy.md) | To close Phase 1 | Accounts and credentials are never created or entered by a session |
| **Which Node this project's shells use** | Before Phase 3 | Node 24.21.0 is now installed under nvm on this machine, but new shells still start on 20.19, so the build chats still run 20.19 and four tools stay pinned behind current. Either the owner makes 24 the default (`nvm alias default 24`), or a small toolchain step makes the project select Node 24 itself. The second needs no change to the owner's environment |
| Hugging Face and Zenodo accounts with tokens, to publish the open dataset | Step 2F | Accounts and credentials |
| A biologist willing to review the evidence-kind mapping, the ten colour classes, the rule for naming groups and, later, the stories | Before launch | It needs a person with the training, and neither the owner nor the sessions have it |
| Turn on private vulnerability reporting for the repository | Before launch | A repository setting |
| A domain, if wanted | Any time | A purchase |
| Five conversations with potential users; two hours using the three closest products | Before Phase 3 | Plan section 5, Phase 1 |

For information: the 1C build session started Docker Desktop on this machine to run OpenTofu, as its work order allowed. It is still running.

## Permissions the owner has given

- **2026-11-25:** push branch `v2` to GitHub and open pull requests. Not given: merging into `main`, deploying, creating accounts, buying anything.
- **2026-11-25:** download about 8 to 10 GB of public datasets to this machine for the pipeline (the AlphaFold DB human archive, Open Targets, STRING and others). Anything much larger needs asking again.

## Log

- **2026-11-25.** Plan written. Branch `v2` created from `main` at `33b521e`. Tag `v1.0.0` and branch `legacy` created at the same commit. Working agreement and this file added. Step 1A started.
- **2026-11-25.** Step 1A reported done (17 commits) and was verified. `v2` pushed and draft pull request 5 opened. Step 1B started.
- **2026-11-25.** Step 1B reported done (16 commits) and was verified. Step 1C started.
- **2026-11-25.** Step 1C reported done (16 commits) and was verified. Phase 1 is built; its first deployment waits on the owner. Phase 2 split into five steps; step 2A started.
- **2026-11-25.** Step 2A reported done (13 commits) and was verified, including byte-identical builds on two operating systems. Steps reordered: 2D and 2E need only small downloads and go next; 2B and 2C wait for the owner's permission to download several gigabytes. Step 2D started.
- **2026-11-25.** The owner cleared the large downloads; the AlphaFold DB archive download was started in the background. Later the same day the owner paused all work. Step 2D was stopped about three quarters through and wrote a handoff note; the download was stopped at 7%; the working tree was saved to a local backup ref. Nothing was pushed after `a76d563`.
- **2026-11-29.** The owner said to continue. Nothing had changed during the pause: `v2` still 17 commits ahead of `origin`, the seven in-progress files and the partial download intact, no Cloudflare secrets set. Step 2D resumed from its handoff note and the archive download restarted.
- **2026-11-29.** Step 2D reported done (22 commits) and was verified: the full atlas is byte-identical on two operating systems, the headline numbers were recomputed independently, and five further faults were all caught. Step 2E started. The AlphaFold DB archive is still downloading in the background, about a fifth done; its server is slow, and it is not needed until step 2B.
- **2026-11-29.** Step 2E reported done (12 commits). Verification passed on the substance and found five small things, which the build session fixed in four more commits; verified again and closed. The app now draws the real proteome: 20,324 of 20,429 proteins, the other 105 listed with their reasons. Work order 2B written.
