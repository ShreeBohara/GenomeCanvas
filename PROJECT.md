# GenomeCanvas: the project in one file

**This is the single source of truth.** Whoever picks the project up, person or agent, of any make, starts here. It says what the project is, what the owner wants, where it stands, what comes next and what is still open. It is short on purpose and points to the detail.

Last brought up to date on **2026-11-29** by the outgoing lead (a Claude session), which then stopped and handed the project to a new lead in the owner's Codex app. If you are that lead, this file is now yours to keep current. If this file and the code disagree, the code is right and this file is stale: fix it.

## 1. What this is

GenomeCanvas is a free, open atlas of the human proteome: all 20,429 reviewed human proteins on a map you can explore, in which any question becomes a **replayable, sourced walkthrough** (a "Trail") made by a person, by the built-in Guide, or by another assistant. Every value on screen says whether it was measured, curated, predicted or generated.

Version 1 (54 proteins, Next.js and FastAPI) is frozen on branch `legacy`. Version 2 is a rebuild from scratch on branch `v2`. Its architecture in one line: **compute offline, serve immutable files, query in the browser, keep one small Worker.** There is no database and no backend server.

Why this shape: a review in November 2026 found that "a protein universe with an AI guide" had been overtaken by funded teams. What was still open ground was the walkthrough: an answer as a typed, replayable script of interface actions with its evidence attached. That is the product. The reasoning is in sections 1 and 2 of the plan and in `reports/`.

## 2. What the owner wants

These are the fixed points. Everything else is the lead's to decide.

- **A top project on a resume**, built as an open-source tool that helps other people. Not a startup.
- **Cheap to run.** Hosting and services under about $20 a month, free tiers preferred. Model API credit is shared with other projects, so keep model cost low without losing quality; visitors bringing their own key, and free replays of recorded answers, are acceptable.
- **Honesty**, about the data (nothing invented, every gap explained) and about whether an idea is any good.
- **An interface that is clean, fast and modern.** The owner said so again, with emphasis, on 2026-11-29. See section 6.
- **Thinking, not obedience.** Before building, look for a better way, a better tool or a better idea, and decide. See section 7.
- The owner alone decides money, accounts, deployments, merges into `main`, and anything public beyond branch `v2`. See section 9.

## 3. Where it stands

**Handed over on 2026-11-29.** The previous lead stopped everything it had running; section 11 says what was stopped and what is saved where. What follows is the state it left.

Phase 1 (foundations) is built. Phase 2 (real data) is about half done. **Nothing is deployed**, because the owner has not yet created the Cloudflare account. All work is on branch `v2`, pushed, with a draft pull request into `main` (number 5) that must not be merged without the owner.

What exists, each part checked independently by the lead after it was built:

- **The app** (`apps/web`, `packages/*`) draws the real proteome: 20,324 of the 20,429 proteins on a similarity map, in one draw call, with group names from the data. A reader can find a protein by gene, name or accession and focus it; the focus is in the address, so any state is a link. A panel says what the map is, how far to trust it, and why 105 proteins are not on it. React 19, Vite, TanStack Router, Tailwind 4, three.js on WebGL 2, one Cloudflare Worker (Hono) serving the app and the data route.
- **The pipeline** (`forge/`, Python) builds 21 checked tables for every reviewed human protein from UniProt and HGNC, and the atlas release the app reads: positions, colour classes, 135 groups (127 named by a statistical test), search vectors, and the unplaced list with reasons. A full build takes about a minute and is byte-identical on macOS and on GitHub's Linux runner. 57 data checks run in every build.
- **Delivery.** CI on every push (lint, types, tests, browser tests, Lighthouse, a dry-run deploy); deploy and preview workflows that wait only for two repository secrets; cloud resources described in OpenTofu.
- **By the numbers** at the last verified commit: 344 TypeScript tests, 220 Python tests, 45 browser tests; first-load JavaScript 107.9 KB gzipped against a 150 KB budget; the whole map painted about 0.1 s after navigation when served locally; 5 to 7 ms to draw a frame of 20,324 points on an Apple M3 Pro.

| Step | What | State |
|---|---|---|
| 1A, 1B, 1C | Repository reset and CI; walking skeleton; data path through object storage, infrastructure as code, delivery | Done and verified, 2026-11-25 |
| 2A | The pipeline's frame, the data model, UniProt and HGNC | Done and verified, 2026-11-25 |
| 2D | Embeddings, the similarity map and how far to trust it | Done and verified, 2026-11-29 |
| 2E | The app reads the real atlas | Done and verified, 2026-11-29 |
| 2B | Structures from AlphaFold DB | **Paused during design.** [Note](docs/build/reports/phase-2b-paused.md); nothing of it is in the build yet |
| 2C | Knowledge graph: Open Targets, STRING, Reactome | Not started |
| 2F | Assemble one release; publish the dataset | Not started |
| — | First deployment; then publish the full atlas to it | Waits on the owner's Cloudflare account |
| Phases 3 to 10 | See section 5 | Not started |

Each step's work order is in `docs/build/briefs/`, its report in `docs/build/reports/`, and the lead's own verification of it in `docs/build/STATUS.md`.

## 4. What comes next

This is the outgoing lead's recommendation. The incoming lead decides, and says why if it differs.

1. **Check this file against reality.** Clone or pull, install, run `corepack pnpm check:all`, run the app and look at it. Read section 7 and form your own view before committing to the list below.
2. **An interface step, pulled forward from Phase 4.** A design system and a proper shell on the real map: type, spacing, colour, components, the panel and inspector, a command bar, how points look at every zoom, a phone layout, the loading, empty and error states. It is the owner's priority, the map is now real so design can be judged on real data, and it needs nothing but this repository: no large download, no account. It touches only `apps/` and `packages/`, so it does not collide with data work in `forge/`.
3. **Step 2B, structures.** Resume from the paused note or start again from its design; the note records every fact and decision so far. Needs the 5.2 GB archive (section 11).
4. **The first deployment**, when the owner has the account (`docs/runbooks/first-deploy.md`), then a small step that publishes the full atlas to the bucket. A live address matters more for a resume project than any further feature, so encourage it early.
5. **Step 2C, the knowledge graph**, then **2F**, one assembled release with the fields the app needs so that it types no claims of its own.
6. **Phase 3**, the engine that draws proteins as their real backbones, then the rest of Phase 4 (a page and a structure view for each protein), then **Phase 5**: Trails, the first stories, a soft launch, and the test of whether anyone wants walkthroughs.

Small follow-ups found along the way are listed, with the step each belongs to, in `docs/build/STATUS.md`.

## 5. The ten phases

The full plan, with each phase's build list, exit criteria and cut line, is `Documents/genomecanvas-2.0-plan.md` (section 5). It estimated 30 to 38 focused weeks. Phases 5 and 6 are both honest places to stop.

| # | Phase | Ships | State |
|---|---|---|---|
| 1 | Foundations | A live skeleton with CI, previews and infrastructure as code | Built; not live until the owner's account exists |
| 2 | The Forge | The whole human proteome as an open dataset with a DOI | Half done: proteins, map and the app's release exist; structures, graph and publishing remain |
| 3 | The Atlas engine | 20,429 real backbones at 60 frames a second | Not started; today the map draws points |
| 4 | Product and design | The interface people actually use | Not started; recommended to begin now (section 6) |
| 5 | Trails and stories | Shareable walkthroughs, a soft launch, **and a test of whether anyone wants them** | Not started; the first command (`focus`) exists |
| 6 | The Guide | An agent that answers by authoring a walkthrough, with public evals | Not started |
| 7 | Lenses | Variant effect, model features, structure comparison | Not started |
| 8 | Machine learning | Three predictive features, honestly evaluated | Not started |
| 9 | Open platform | MCP, a Python package, your own data | Not started |
| 10 | Harden, launch, publish | Five-year durability, launch, papers | Not started |

**Where the build has already departed from the plan**, so the plan's text is not read as current:

- The map is laid out with t-SNE, not UMAP; it kept neighbourhoods better on this data.
- 105 proteins have no embedding and are not placed. The plan expected three.
- There is no pipeline orchestrator, only plain typed stages with a content-addressed cache (decision record 8).
- A result that differs in its last bits between machines is computed once and pinned with its provenance (decision record 12).
- Phase 2 was split into steps and reordered so that real data reached the screen early: 2A, 2D, 2E, then 2B, 2C, 2F.
- A deployment would show a 200-protein sample, and say so, until the full atlas is published separately. A deploy must never wait on the full data build, because UniProt replaces the pinned files every eight weeks.
- AlphaFold DB's human archive is 5.18 GB of gzipped mmCIF and PDB text, not BinaryCIF.

## 6. The interface

**Where it is today: honest and working, not yet designed.** One panel of text sections beside the map, native controls, group names on the map. There is no command bar, no page for a protein and no structure view. Known weak spots: points do not shrink as the view zooms out, which makes the light theme heavy and a phone screen a blob; the panel cannot be collapsed on a phone; the four kinds of evidence are told apart in words only.

**The bar the owner set: clean, fast, modern.** What that means here:

- **Fast** is measured, and kept in CI where it can be: first-load JavaScript within 150 KB gzipped; the whole map on screen within 1.5 s on an ordinary connection; 60 frames a second with every protein drawn; a response to any action within 100 ms; search within 30 ms.
- **Clean** is the eight rules in the plan's section 3.6: the view is the page, colour belongs to the data, words are about biology, tables for tabular things, motion that explains and stops under reduced motion, keyboard first, a flat labelled map.
- **Modern** is not a look to copy. It is current, restrained, well typeset, right from 360 to 2,560 pixels in both themes, with one command bar that searches, acts and asks. Survey what good tools look like now and choose the component and motion layers deliberately, with the bundle budget in mind; nothing here is locked in beyond React and Tailwind.
- **Honest** stays: every value says what kind of thing it is, and the limits of the map are on screen.

**How to judge it.** Look at it. Every interface step ends with the lead viewing the page at 1440 by 900 and 375 by 812 in both themes, and showing the owner. The owner's reaction is a real input; show early and often. Lighthouse, an accessibility audit and the budgets are floors, not the goal.

## 7. Think before you build

The plan is a proposal by the previous lead, not a contract. The fixed points are section 2, the hard rules in `AGENTS.md`, and what has been verified. The rest is open, and the owner wants it questioned.

Before starting a phase, spend a bounded effort, an hour and not a day, on what has changed: tools, libraries, models, and projects like this one. The last survey is in `reports/`, dated 2026-11-25. Things worth a fresh look now:

- **The order of work.** Interface before more data, as section 4 suggests? Or finish the data first?
- **The component layer.** Everything in the interface is hand-rolled on Tailwind tokens. Would accessible primitives and a small motion library be better, and what do they cost in bytes?
- **The renderer.** three.js on WebGL 2 is comfortable at 20,000 points. Drawing 20,000 backbones is the real test; decide WebGPU at the Phase 3 spike with a measurement, not before.
- **The map.** It keeps about half of each protein's ten nearest neighbours. A newer layout method or a newer protein model might do better, and could place the 105; the comparison code exists in `forge/`.
- **Querying in the browser.** The plan assumes DuckDB compiled to WebAssembly for the tables. Is that still the best trade against its size?
- **The host.** Cloudflare was chosen and nothing is deployed, so changing costs little today. The needs are: static files with byte ranges, one small function, under $20 a month.
- **The Guide.** The plan assumed one vendor's model. Choose the model when Phase 6 starts, behind an interface that does not care which; keep the rule that code, not the model, checks every sentence against its evidence.
- **Demand.** Nobody has yet asked for walkthroughs. The owner has not yet had the five conversations with possible users that the plan asks for. Phase 5's test and its stop rule exist for this; do not skip them.

**To change course:** write a decision record in `docs/adr/` that supersedes the old one, update this file, and tell the owner in a few lines what changed and why. Thirteen records exist; `docs/adr/README.md` lists them. A change to a fixed point needs the owner.

## 8. How the work is run

One lead, many workers. It has worked for six steps, and the reason is the fourth point.

1. **The lead decides the next step** and writes a work order in `docs/build/briefs/` ([template](docs/build/briefs/TEMPLATE.md)): the goal, what is already decided, what is open, numbered exit criteria that each demand evidence, what is out of scope, and what to cut first if it runs long. A work order is for someone who has seen nothing.
2. **The lead starts a worker** with a short starting prompt ([`docs/build/prompts/worker.md`](docs/build/prompts/worker.md)), on a model chosen for the task.
3. **The worker builds**, commits in small steps, and reports with what it ran and what it printed.
4. **The lead checks the work itself and never takes a report on trust:** a fresh clone and the full checks; a rebuild compared hash by hash; the headline numbers recomputed with code that shares nothing with the worker's; faults injected that the worker did not try; the app looked at. Findings go back to the same worker. So far this has caught, among other things, two numbers that could have been typed into the page without any test noticing.
5. **The lead records** the result in `docs/build/STATUS.md`, updates this file, commits and pushes.

**Choosing the model is the lead's call, task by task.** Use what the task needs, and adjust:

| The task | Model |
|---|---|
| Leading: deciding, writing work orders, verifying | The strongest available |
| Building something novel or easy to get subtly wrong: interface design, the rendering engine, numerical code that must match across machines, anything that could quietly corrupt data or mislead a reader | The strongest, or the next one down with a tight work order |
| Building to a clear work order that has tests | A middle model |
| Mechanical work: renames, keeping documents in step, dependency updates, running the checks and summarising, regenerating fixtures | The smallest |
| A second opinion on a risky change | A different model from the one that wrote it |

Move a task up when a worker comes back partial or fails verification twice, and down when a step turns out to be routine. Note the model each step used in the ledger, so the next choice is better informed. Until 2026-11-29 the lead ran on Claude Fable 5.2 and every worker on Claude Opus 5.5. The owner's Codex app then listed, in its own words: GPT-6.2 Astra, "our most capable model for complex coding and professional work"; GPT-6.2 Sol, "fast, go-to model for coding and everyday work"; GPT-6.1 Terra, "efficient model that excels at visual understanding and computer use"; and GPT-6 Luna, "fast and affordable model for easier tasks". Check your tool's current list; it will have moved on.

**Where the tool has subagents, they are the workers.** In Codex a subagent inherits the lead's model and reasoning level unless told otherwise, so name both when delegating, or the routine work runs at the lead's price.

**Two sessions never write to one checkout at once.** Run steps one after another, or in parallel only in separate worktrees or clones on files that do not overlap.

**Handing over again.** Stop each worker with a request to write `docs/build/reports/<step>-paused.md`; save anything unfinished; bring sections 3, 4 and 11 of this file up to date; and give the owner a fresh copy of the lead's starting prompt, [`docs/build/prompts/lead.md`](docs/build/prompts/lead.md).

## 9. What the owner has allowed, and what waits on the owner

**Allowed, both on 2026-11-25:** pushing branch `v2` and opening pull requests; downloading about 8 to 10 GB of public scientific datasets into the ignored `build/` folder. The licence (Apache-2.0 for code, CC BY 4.0 for data) is confirmed.

**Not allowed without asking:** merging into `main`, deploying, creating accounts, entering credentials, buying anything, changing repository or machine settings, pushing any branch but `v2`, downloads much larger than the above.

**Waiting on the owner:**

| What | Needed for |
|---|---|
| A Cloudflare account, two buckets, a token and two repository secrets (`docs/runbooks/first-deploy.md`) | The first deployment, which closes Phase 1 |
| A biologist to review the evidence-kind mapping, the ten colour classes, the rule for naming groups and, later, the stories | Before launch |
| Five conversations with possible users; two hours with the three closest products | Before Phase 3, by the plan |
| Accounts on Hugging Face and Zenodo | Publishing the dataset, step 2F |
| Private vulnerability reporting turned on; a domain, if wanted | Before launch |
| Whether the framework and host stand as chosen; where `RESUME_DOSSIER.md` should live; which Node version the machine defaults to (it is 20, CI uses 24, and four tools are pinned behind current because of it) | Any time |

## 10. Where everything is

| Path | What |
|---|---|
| `PROJECT.md`, `AGENTS.md`, `docs/commands.md` | This file; the rules; every command |
| `Documents/genomecanvas-2.0-plan.md` | The plan: verdict, product, architecture, the ten phases, risks |
| `reports/`, `research_notes/` | The research behind the plan, November 2026 |
| `docs/build/STATUS.md` | The ledger: how each step was verified, what was measured, follow-ups, the log |
| `docs/build/briefs/`, `docs/build/reports/`, `docs/build/prompts/` | Work orders, workers' reports, starting prompts |
| `docs/adr/` | Decision records |
| `docs/data/`, `docs/formats/`, `docs/runbooks/` | The data dictionary and how to read the map; the file formats; steps only the owner can take |
| `apps/web/`, `packages/` | The app and its Worker; the protocol, the release reader, the engine, the design tokens |
| `forge/` | The data pipeline, its locks, its committed sample and its licence ledger |
| `infra/`, `.github/workflows/` | Cloud resources as code; CI, deploy, preview and the full data build |

## 11. The pause of 2026-11-29, and how to resume

**What was stopped.** The worker on step 2B, about fifteen minutes in, during design; it wrote [`docs/build/reports/phase-2b-paused.md`](docs/build/reports/phase-2b-paused.md). The local development server. Nothing else was running: no scheduled jobs, no other workers.

**What is saved where.**

- Everything verified is on `v2` and pushed.
- Step 2B's three unfinished modules, about 900 lines, are in the repository as a patch, [`docs/build/wip/phase-2b-structures.patch`](docs/build/wip/phase-2b-structures.patch). They are untested and do not pass lint or the type check as left, which is why they are not in the tree. `git apply docs/build/wip/phase-2b-structures.patch` restores them. Whether to build on them or start again from the note's design is the next lead's call.
- **Only on the owner's machine,** in the ignored `build/` folder: the pipeline's download cache (about 250 MB, fetched again automatically from `forge/downloads.lock.json`) and the AlphaFold DB archive for step 2B, `build/forge-cache/incoming/afdb-human-v6/UP000005640_9606_HUMAN_v6.tar`. The download finished at the pause: 5,177,506,304 bytes, as the server reports; SHA-256 `1de6f3d7df0373be7d49e61cb4a9eb501b0a2216aeec262471812fac9faeeaa6`, computed once; the tar lists cleanly to its end with 47,172 members, a model in mmCIF and in PDB for each of 23,586 predictions, which is the count AlphaFold DB publishes. By file name alone, 20,288 of the 20,429 reviewed proteins have a model in it and 141 do not; 215 proteins come as fragments. No model has been opened or compared with its protein's sequence yet. It is not yet pinned in the lock. An agent working elsewhere fetches it from `https://ftp.ebi.ac.uk/pub/databases/alphafold/latest/UP000005640_9606_HUMAN_v6.tar`; expect an hour or more.
- Also only there: two local backup refs, `refs/backup/pause-2026-11-25` and `refs/backup/pause-2026-11-29`, holding the working tree at each pause. And Docker Desktop, which an earlier step started for OpenTofu and which is still running with no containers; quit it if it is not wanted.

**To resume:** a lead agent is started with the prompt in [`docs/build/prompts/lead.md`](docs/build/prompts/lead.md), and begins at section 4.
