# Build status

Maintained by the orchestrating session. Build sessions read this and do not edit it.

**Plan:** [`Documents/genomecanvas-2.0-plan.md`](../../Documents/genomecanvas-2.0-plan.md) · **Branch:** `v2` · **Pull request:** #5 (draft) · **v1:** tag `v1.0.0`, branch `legacy`

## Paused

**The owner paused all work on 2026-11-25.** Nothing is running. Do not start, resume or push anything until the owner says to continue.

| Thing | State at the pause |
|---|---|
| Steps 1A, 1B, 1C, 2A | Done, verified, pushed |
| Step 2D | About three quarters done. 16 commits on `v2`, **not pushed**: the tip has not passed `check:all`. Seven in-progress files are uncommitted in the working tree. Its handoff note is [`reports/phase-2d-paused.md`](reports/phase-2d-paused.md) |
| The whole working tree, in-progress files included | Saved in the local ref `refs/backup/pause-2026-11-25`. To see it: `git show --stat refs/backup/pause-2026-11-25` |
| AlphaFold DB human archive | Download stopped at 381,325,312 of 5,177,506,304 bytes (7%), in `build/forge-cache/incoming/afdb-human-v6/`. It resumes from there. It was arriving at about 140 KB a second, so the rest is roughly nine hours on this connection |
| Build chats | All idle. The 2D chat holds the context for finishing 2D |

**To resume, in this order:**

1. Finish step 2D: message the 2D build session to continue from its handoff note (or, if that session is gone, start a new one with the note and work order 2D). Its seven numbered steps end with a fresh-clone `check:all`, a push, and the final report.
2. Verify 2D independently, as with the earlier steps, and record it here.
3. Restart the archive download. The command is resumable: `curl -L -C - -o UP000005640_9606_HUMAN_v6.tar https://ftp.ebi.ac.uk/pub/databases/alphafold/latest/UP000005640_9606_HUMAN_v6.tar`, run in that folder, then compare the size with 5,177,506,304 and record the SHA-256.
4. Write and start step 2E (the atlas on real data), then 2B (structures) and 2C (the knowledge graph), which the owner has now cleared.

## Where things stand

| Step | What | Work order | Status | Verified by orchestrator |
|---|---|---|---|---|
| 1A | Repository reset, toolchain, CI definition | [`briefs/phase-1a.md`](briefs/phase-1a.md) | **Done** ([report](reports/phase-1a.md)) | Yes, 2026-11-25 |
| 1B | Walking skeleton, local end to end | [`briefs/phase-1b.md`](briefs/phase-1b.md) | **Done** ([report](reports/phase-1b.md)) | Yes, 2026-11-25 |
| 1C | Data path through R2, infrastructure as code, delivery | [`briefs/phase-1c.md`](briefs/phase-1c.md) | **Done** ([report](reports/phase-1c.md)) | Yes, 2026-11-25 |
| — | **First deployment** | [`runbooks/first-deploy.md`](../runbooks/first-deploy.md) | **Waiting on the owner** | — |
| 2A | The Forge: pipeline frame, data model, identity, UniProt | [`briefs/phase-2a.md`](briefs/phase-2a.md) | **Done** ([report](reports/phase-2a.md)) | Yes, 2026-11-25 |
| 2D | Embeddings, the similarity map and how far to trust it, atlas files | [`briefs/phase-2d.md`](briefs/phase-2d.md) | **Paused**, about three quarters done ([handoff note](reports/phase-2d-paused.md)) | — |
| 2E | The atlas on real data (the app) | not written yet | Waiting on 2D | — |
| 2B | Structures: AlphaFold DB, backbone packs | not written yet | Cleared to download; waiting on 2D and 2E | — |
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
| First-load JavaScript for the shell | 99.6 KB gzip, against a 150 KB budget | 1B report |
| Engine chunk (three.js and the atlas) | 132.3 KB gzip | 1B report |
| Worker bundle | 20.05 KiB gzip | 1C report |
| 20,429 points | 1 draw call; frame time capped at the display's 16.7 ms; 4.6 to 6.3 ms draw plus GPU wait | 1B report. Points, not ribbons |
| Lighthouse on the skeleton, in CI under software rendering | Performance 74 to 79; accessibility 100; best practices 100; SEO 91 | 1C report. Performance is 85 to 87 on a real GPU |

| Full build of the UniProt tables | 20,429 proteins, 15 tables, 54.6 MB; 54.5 s and 1.56 GB peak on this machine; 87 to 95 s on a free GitHub runner, downloads included | 2A report and my own run |

## Learned in step 2D so far (from its handoff note; not yet verified by the orchestrator)

- **105 reviewed proteins have no UniProt embedding, not 3.** Three are over 12,000 residues; 102 are outside UniProt's one-protein-per-gene set. They will not be placed on the similarity map. The plan's figure was wrong.
- **t-SNE preserved neighbourhoods better than UMAP** on these vectors (mean trustworthiness and continuity 0.968 against 0.94 or less), so the map uses t-SNE. The plan assumed UMAP.
- **Compression:** 256 dimensions at one byte each keeps 92% of each protein's ten nearest neighbours; the vectors file is 5.2 MB.
- **Function transfer from neighbours beats a naive baseline** in all three GO aspects (for example 0.344 against 0.091 for molecular function), and drops to 0.177 when neighbours from the same family are excluded.
- **The points file for the whole proteome is 183,877 bytes**, inside the 200 KB first-paint target.

## Follow-ups noted during verification

Small, none blocking. Each belongs to the step named.

| What | When |
|---|---|
| The release route sets `Content-Length` from the first bucket read; if the manifest is replaced between its two reads the length can be one version stale. Take it from the second read. | 2E, when the route is next touched |
| The upload command reads a whole object to learn whether it exists. Move to R2's S3 `HEAD` before uploading gigabytes. | 2E |
| Preview releases under `pr-<number>/` are never cleaned up. Add a lifecycle rule. | 2E |
| Cache hashed release files with the Workers Cache API. | Phase 10 |
| The light theme's orange and vermillion categories are the closest pair; check with a colour-vision simulator. | Phase 4 |
| The proposed mapping from UniProt's 23 evidence codes to measured, curated and predicted needs a biologist's review (`docs/data/dictionary.md`, last section). | Before launch |
| When UniProt publishes its next release, the full build stops until the lock is refreshed. That is by design; the sample build and CI are unaffected. | When it happens |
| 152 proteins have no AlphaFold DB link in UniProt, titin among them. Step 2B must not assume one model per protein. | 2B |
| Join Open Targets on the crosswalk's Ensembl gene, never on UniProt's raw cross-references, which include alternative-haplotype genes. | 2C |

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
| **A newer Node for this project's shells** | Soon | Changes the owner's environment. The build chats run Node 20.19, CI runs Node 24, and four tools are pinned behind current because of it. Node 26 is already installed under nvm on this machine, but Node 25 and later no longer ship corepack, which the scripts use to run pnpm; Node 24 (`nvm install 24`) is the version that fits as things stand |
| Hugging Face and Zenodo accounts with tokens, to publish the open dataset | Step 2F | Accounts and credentials |
| A biologist willing to review the evidence-kind mapping and, later, the stories | Before launch | It needs a person with the training, and neither the owner nor the sessions have it |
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
