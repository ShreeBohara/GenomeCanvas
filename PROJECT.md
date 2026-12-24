# GenomeCanvas: the project in one file

**This is the single source of truth.** Whoever picks the project up, person or agent, of any make, starts here. It says what the project is, what the owner wants, where it stands, what comes next and what is still open. It is short on purpose and points to the detail.

Updated **2026-12-22** by the current lead. Section 3 records what runs, section 4 is the build order, and section 9 records the owner’s decisions.

## 1. What this is

GenomeCanvas is a free, open atlas of the human proteome: all 20,429 reviewed human proteins on a map you can explore, in which any question becomes a **replayable, sourced walkthrough** (a "Trail") made by a person, by the built-in Guide, or by another assistant. Every value on screen says whether it was measured, curated, predicted or generated.

Version 1 (54 proteins, Next.js and FastAPI) is frozen on branch `legacy`. Version 2 is a rebuild from scratch on branch `v2`. Its architecture in one line: **compute offline, serve immutable files, query in the browser, keep one small Worker.** There is no database and no backend server.

The working product includes the map, individual protein pages, the first two-step walkthrough and a local viewer for predicted protein structures. The hypothesis to test is whether following that path and checking the evidence helps someone explain a protein to another person. Interactive molecular stories already exist. [Decision 14](docs/adr/0014-test-a-sourced-trail-early.md) explains the test.

## 2. What the owner wants

These are the fixed points. Everything else is the lead's to decide.

- **A top project on a resume**, built as an open-source tool that helps other people. Not a startup.
- **Cheap to run.** Hosting and services under about $20 a month, free tiers preferred. Model API credit is shared with other projects, so keep model cost low without losing quality; visitors bringing their own key, and free replays of recorded answers, are acceptable.
- **Honesty**, about the data (nothing invented, every gap explained) and about whether an idea is any good.
- **An interface that is clean, fast and modern.** The owner said so again, with emphasis, on 2026-11-29. See section 6.
- **Thinking, not obedience.** Before building, look for a better way, a better tool or a better idea, and decide. See section 7.
- The owner alone decides money, accounts, deployments, merges into `main`, and anything public beyond branch `v2`. See section 9.

## 3. Where it stands

**The map is the page.** It fills the window. The bar, the role key, the zoom controls and a chosen protein's panel float over it, and even with a protein chosen they leave it 80% of the screen or more at the five sizes measured, from 360 × 640 to 2560 × 1440. On a phone held sideways it is 64%. A chosen protein stands out, and those of its ten closest by sequence that are in view are ringed and named. The panel says what the protein does and lists the ten, and says how many of them are also among its nearest dots. Pointing at a role brings it out, choosing it keeps it so while the others fade, and an empty click or Escape lets go of a protein. The address carries the protein, the roles and the part of the map, so a link shows someone else the same view. One bar finds proteins, regions and roles. [Pictures, before and after](docs/build/visuals/map-screen/README.md) · [Report](docs/build/reports/map-screen.md)

**Explore shapes on the map.** All 20,324 placed proteins appear as dots first. Zoom into a neighbourhood or select **Compare shapes**. Where there is room, dots become simplified outlines of real AlphaFold backbones. The full edition includes 20,075 eligible proteins. The 211 placed proteins with separate model pieces and the 38 placed proteins without a model stay dots. Search also finds the 105 proteins without coordinates. Colour identifies broad biological role. Each outline has its own scale and deposited orientation. [16-second recording](docs/build/visuals/map-shapes/explore-p53-and-rela.mp4) · [Both screen sizes and themes](docs/build/visuals/map-shapes/README.md) · [Decision 17](docs/adr/0017-show-simplified-backbones-on-the-map.md)

**Find a protein by the name you know.** Search takes a gene symbol, an accession or any name that UniProt or HGNC records, and says which name matched: HER2 finds ERBB2. The name of a part finds the protein it is cut from, so bradykinin finds KNG1. A list that is cut short says how many proteins match. On the map, every region name stands on a protein of its own group. A name that no source records, such as alpha-SMA, still finds nothing. [Pictures](docs/build/visuals/names-search-updates/README.md) · [What a reader still cannot find](docs/build/reports/names-search-updates.md#what-a-reader-still-cannot-find) · [The names file](docs/formats/other-names-1.md)

**Read what a protein does.** Every protein page opens its exact UniProt record on demand. The first available function sentence comes from the reviewed entry. Expand it for the complete source wording and evidence, or open location, disease involvement, keywords and sequence features. Of 20,429 proteins, 17,361 have a function statement and 3,068 say it is missing. A compatible sequence feature can open directly on the model. Disulfide bonds mark their participating residues. [Full p53 record and bond example](docs/build/visuals/curated-proteins/README.md) · [Earlier screens](docs/build/visuals/map-reading-before/README.md) · [Curated record format](docs/formats/curated-records-1.md)

**Protein structures.** Of the 20,429 proteins, 20,169 have a single model, 214 have separately predicted pieces and 46 have a recorded reason for absence. The full-resolution page shows the deposited backbone and confidence. For 42 models with older source sequences, the record states the difference and withholds mapping from current sequence features. [Structure file format](docs/formats/backbones-1.md) · [Source verification](docs/build/reports/structure-input.md)

**Shared protein links now identify the protein and atlas edition.** The preview title starts with “Full atlas” or “Sample atlas”, followed by the protein name and accession. Its description identifies the exact edition and UniProt release. The ordinary link follows the current atlas. **Link to this edition** keeps the same record and evidence after an update. The lead checked the response locally with JavaScript off. A public messaging app can fetch it once the atlas has a public address. [BRCA1 in the local app](http://localhost:5173/p/P38398) · [Current and saved preview examples](docs/build/visuals/protein-pages/link-previews.png)

Every protein page shows curated sequence length, how it compares with other proteins in its edition, and its predicted map position or the recorded reason it has none. [Phone and desktop views](docs/build/visuals/protein-pages/record.webp) · [Evidence on a phone](docs/build/visuals/protein-pages/evidence.webp)

The p53 and titin walkthrough also opens offline as a [single reading file](docs/build/visuals/offline-walkthrough/p53-titin-sample-b52f02eab451.html).

- **Coverage.** The full edition publishes 27 scientific tables and 94 atlas files including its manifest. The offline sample covers 200 proteins, including 176 placed single-model shapes. Both preserve older edition links and the p53 and titin walkthrough.
- **Verification and speed.** Both editions were built twice from empty caches on this Mac, and all 123 full and 44 sample files came out the same. Linux built the same 123 files after the push of 2026-12-22. The M3 Pro measured 59.9 fps median at 1440 × 900 in two draw calls, with 47.7–59.5 fps at the slowest 1%. First-map data is 191,515 of the 200,000 bytes allowed, and first-load JavaScript 142.6 of the 150 KB. On December 23 all 217 sample and 72 full-edition browser tests passed on the merged code. [Measurements and check results](docs/build/STATUS.md#map-shapes-and-curated-protein-pages-2026-12-03). The older slow-4G walkthrough results remain in the November ledger.
- **Delivery.** The owner approved one public staging deployment of the 200-protein sample at `94ddd34` for a Slack self-DM test. Nothing is published yet. Since 2026-12-21 no push publishes: the owner starts the Deploy workflow by hand and approves the run ([decision 19](docs/adr/0019-publishing-by-hand.md)). The BRCA1 preview has been verified locally and still needs a public check.

| Step | What | State |
|---|---|---|
| 1A, 1B, 1C | Repository reset and CI; walking skeleton; data path through object storage, infrastructure as code, delivery | Done and verified, 2026-11-25 |
| 2A | The pipeline's frame, the data model, UniProt and HGNC | Done and verified, 2026-11-25 |
| 2D | Embeddings, the similarity map and how far to trust it | Done and verified, 2026-11-29 |
| 2E | The app reads the real atlas | Done and verified, 2026-11-29 |
| 2B | Structures from AlphaFold DB | Protein viewer verified. Full and sample releases match on macOS and Linux, 2026-12-02. |
| 2C | Knowledge graph: Open Targets, STRING, Reactome | Not started |
| 2F | Assemble one release; publish the dataset | Not started |
| — | First public staging deployment | Sample at `94ddd34` approved, from before the structures and the function text. Waits for the owner to follow the [setup guide](docs/runbooks/first-deploy.md), and perhaps to approve a newer commit first, now that round one and the map screen are merged |
| Atlas reading layout | Responsive map, search and evidence inspector (first slice of Phase 4) | Built and verified, 2026-11-30 |
| First sourced Trail | Two reviewed proteins, step links, text reading path and release evidence | Built and verified locally on the sample and full atlas, 2026-11-30 |
| Reader search | Open the intended protein, keep similar results distinguishable, and preserve keyboard or touch selection | Built and verified, 2026-11-30 |
| Durable, faster replay | Retain earlier evidence, prioritise reading on a shared link and verify compressed transfers | Built and verified using local publication and update of two editions of each profile, 2026-11-30 |
| Offline reading and the phone map | Save the reviewed explanations, read them offline, and keep the full map visible on a short screen | Verified on both editions, 2026-11-30 |
| Protein reading pages | Current and edition-specific record links with length comparisons and traceable evidence | Verified on both editions, 2026-12-02 |
| Map shapes and curated protein reading | Predicted neighbours, sourced function and sequence features | Built on both editions, 2026-12-03. See the December 3 ledger. |
| Shared protein link previews | Verified protein name, edition and source version in the first response to a shared link | Verified locally on both editions, 2026-12-02 |
| Publishing by hand and the public page | No push publishes; a setup guide that works and a README that is true | Done and verified, 2026-12-21 |
| Names, search and data updates | Region names on their own proteins, search by everyday names, a rehearsed move to a new UniProt release, and downloads that continue | Done and verified, 2026-12-22 |
| The map screen | The map fills the window; proteins, roles and regions answer the hand; a link carries the view | Done and verified, 2026-12-23 |
| Steady browser tests | A slow computer no longer turns a sound browser test red; a broken app still does | Done and verified, 2026-12-23 |

Each step's work order is in `docs/build/briefs/`, its report in `docs/build/reports/`, and the lead's own verification of it in `docs/build/STATUS.md`.

## 4. What comes next

**The way to a first public version, from 2026-12-21.** The owner asked the lead to review the whole project and then to start the first of three rounds. [The review](docs/build/STATUS.md#a-review-of-the-whole-project-2026-12-21) found the foundations sound and four faults in the way of a public version: 30 of the 117 region names stand over other groups' proteins, search misses everyday names such as HER2, the next UniProt release cannot be loaded, and adding the Cloudflare secrets would publish on every push. It also found that the walkthroughs, which are what sets this project apart, had fallen to the end of the queue. The order from here:

1. **Round one, two steps in parallel: done and merged on 2026-12-21 and 22.** The data ([`names-search-updates`](docs/build/briefs/names-search-updates.md), [record](docs/build/STATUS.md#names-search-and-data-updates-2026-12-22)): names on their own proteins, search by everyday names, a data update that runs, and the download fix. Delivery and the public page ([`publish-by-hand`](docs/build/briefs/publish-by-hand.md), [record](docs/build/STATUS.md#publishing-by-hand-and-the-public-page-2026-12-21)): nothing is published unless the owner starts it, a setup guide that works, and a README that is true.
   Beside them, a small step ([`steady-browser-tests`](docs/build/briefs/steady-browser-tests.md)): verified and merged on 2026-12-23 ([record](docs/build/STATUS.md#steady-browser-tests-2026-12-23)). A slow computer no longer turns the browser tests red, and a broken app still does.
2. **Round two, one step after the other,** because they change the same files: `map-screen`, then `protein-page-design`. The owner had it started on 2026-12-22. The map screen is verified and merged ([record](docs/build/STATUS.md#the-map-screen-2026-12-23)). The protein page is finished in a chat of its own and not merged; the owner approved its look on 2026-12-23. All work is paused since that evening, at the owner's request.
3. **Round three: three sourced walkthroughs that open the site, then a public launch.** `walkthrough-biology` is the starting point. [Five stories](docs/build/reports/walkthrough-stories.md) are researched and checked, with the numbers, quotes and sources of every step ([record](docs/build/STATUS.md#stories-for-the-first-walkthroughs-2026-12-23)); the owner picks three. Each needs a biologist's review before launch.
4. **After launch:** the loupe, the lighter engine, and the drug and pathway data (step 2C).

The interface phase below keeps its record. Its remaining steps follow the order above.

**The interface phase, from 2026-12-19.** The owner asked for the interface to become modern, unique and interactive, and handed the lead role to Claude (section 9). An independent review measured what was wrong ([pictures](docs/build/visuals/interface-before/README.md)). [Decision 18](docs/adr/0018-an-instrument-with-a-loupe.md) chose the direction from three prototypes ([pictures](docs/build/visuals/interface-direction/README.md)): an instrument whose map fills the window, a loupe that names the proteins under it, and a protein page set as a plate. The steps, each with its work order in `docs/build/briefs/`:

1. **Readable region names** (`region-names`): verified and merged on 2026-12-19 ([record](docs/build/STATUS.md#readable-region-names-2026-12-19)). In the full edition 117 of the 135 groups have a name; no name is shared or broad. **A map engine that answers the hand and survives the device** (`map-engine`): verified and merged on 2026-12-19 ([record](docs/build/STATUS.md#a-map-engine-that-answers-the-hand-and-survives-the-device-2026-12-19)). A press on a dot now chooses the dot drawn there, the map draws only when something changes, and it survives losing the GPU.
2. **The interface's foundation** (`interface-foundation`): verified and merged on 2026-12-19 ([record](docs/build/STATUS.md#the-interfaces-foundation-2026-12-19)). Every screen sits in one frame with a skip link, IBM Plex and Newsreader come from our own origin, and colour, type, spacing, motion and layers are tokens in both themes, with a test that holds every text colour at AA.
3. **The map screen** (`map-screen`): verified and merged on 2026-12-23 ([record](docs/build/STATUS.md#the-map-screen-2026-12-23)). The map is the page, every control on it answers the hand, and a link carries the view. **The protein page** (`protein-page-design`): started on 2026-12-23, the second half of round two.
4. **The loupe** (`loupe`), which replaces "Compare shapes": after launch.
5. **A walkthrough about biology** (`walkthrough-biology`): the start of round three, and no longer the first thing to cut.
6. **Measure and show:** the budgets at pixel ratios 1 and 2, before and after pictures, and a recording.
7. **A lighter engine** (`engine-webgl2`), after launch: drawing with WebGL 2 directly instead of three.js, which is 92% of the engine's compressed bytes, about 130 KB less to fetch before the map appears. It replaces part of decision 3, so a decision record comes first. The slow-4G measurement in step 6 says how much it matters.

The items below record how the earlier slices of the interface were reached.

1. **Make the atlas readable.** Complete. The new layout, point sizes, labels and contrast passed the checks in section 3.
2. **Build one sourced walkthrough locally.** Complete. The p53 and titin example reads its evidence from the exact sample or full atlas and works as text. Following Next to titin and opening its link directly now restore the same map view.
3. **Make the first reader tasks work.** Complete. Search returns the intended protein, a shared step can show its verified answer while graphics are unavailable, and older links reopen after an update. The lead checked ordinary exploration and recovery from missing or damaged evidence as well. [Decision 15](docs/adr/0015-retain-and-read-the-cited-edition.md)
4. **Give every protein a readable, shareable page.** Complete locally. Each accession can open the current record or an exact saved edition. The same page template serves the name and edition to a preview reader before any scripts run. After an approved deployment, verify the card in a messaging app using the public address.
5. **Try it with people.** The reading copy is ready. A local link only opens on the computer running the atlas. The saved file brings the verified explanations and citations to another device. The map, search and link-sharing tasks need a running atlas. The owner arranges the conversations in section 9. Observe whether readers can explain the result and find or reuse its evidence. Compare with the same information in plain text. The later Phase 5 demand test has a separate stop rule. Hosting is optional for these first conversations.
6. **Show the structure on the protein page.** The owner chose this work ahead of the reader sessions on 2026-12-02. Each page opens its checked model or explains the gap. Long proteins retain their individual fragments. [Decision 16](docs/adr/0016-show-independent-alphafold-models.md)
7. **Compare neighbours and read their biology.** The two screens are built. The next reader task is to search for p53, compare it with RELA, read the curated function and find the source for one claim. Ask whether the reader can distinguish predicted shape from evidence for function. [Before](docs/build/visuals/map-reading-before/README.md) · [Map](docs/build/visuals/map-shapes/README.md) · [Protein record](docs/build/visuals/curated-proteins/README.md)

**Next input.** No reader sessions or independent biological review have been recorded. Bring the anonymised observations and corrections in section 9. The lead will use the first concrete question to select the next walkthrough and its evidence. The five-second target is still open for the full atlas on slow 4G. A hosted trace or reader-observed wait will guide further work on that path.

[Decision and alternatives](docs/adr/0014-test-a-sourced-trail-early.md) · [Verification ledger](docs/build/STATUS.md)

## 5. The ten phases

The original long-range plan, with each phase’s build list, exit criteria and cut line, is `Documents/genomecanvas-2.0-plan.md` (section 5). It estimated 30 to 38 focused weeks. Phases 5 and 6 are both honest places to stop.

| # | Phase | Ships | State |
|---|---|---|---|
| 1 | Foundations | A live skeleton with CI, previews and infrastructure as code | Built. Decision 19 removed the previews. The approved staging test waits for the owner's setup. |
| 2 | The Forge | The whole human proteome as an open dataset with a DOI | Protein, map and structure data are verified on macOS and Linux. The graph and dataset publication remain open. |
| 3 | The Atlas engine | Draw available backbones at 60 frames a second | The production map draws verified backbones where neighbours have room. The M3 Pro measurements and limits are in the December 3 ledger. The M1 Air reference remains unmeasured. |
| 4 | Product and design | The interface people actually use | Redesign under way, 2026-12-19: [decision 18](docs/adr/0018-an-instrument-with-a-loupe.md) and the steps in section 4. Before it: the atlas layout, individual protein pages, shared-link previews and interactive structure view work locally. |
| 5 | Trails and stories | Shareable walkthroughs, a soft launch, **and a test of whether anyone wants them** | One authored walkthrough works locally. Reader sessions, authoring and launch remain open. |
| 6 | The Guide | An agent that answers by authoring a walkthrough, with public evals | Not started |
| 7 | Lenses | Variant effect, model features, structure comparison | Not started |
| 8 | Machine learning | Three predictive features, honestly evaluated | Not started |
| 9 | Open platform | MCP, a Python package, your own data | Not started |
| 10 | Harden, launch, publish | Five-year durability, launch, papers | Not started |

**Where the build has already departed from the plan**, so the plan's text is not read as current:

- The map is laid out with t-SNE, not UMAP; it kept neighbourhoods better on this data.
- 105 proteins have no embedding and are not placed. The plan expected three. Separately, AlphaFold DB v6 supplies a model for 20,383 reviewed proteins, including 214 in independent fragments. The other 46 records explain the missing model.
- There is no pipeline orchestrator, only plain typed stages with a content-addressed cache (decision record 8).
- A result that differs in its last bits between machines is computed once and pinned with its provenance (decision record 12).
- Phase 2 began with 2A, 2D and 2E so real data reached the screen early. Section 4 now puts a local walkthrough before the remaining data steps.
- A deployment would show a 200-protein sample, and say so, until the full atlas is published separately. A deploy must never wait on the full data build, because UniProt replaces the pinned files every eight weeks.
- AlphaFold DB's human archive is 5.18 GB of gzipped mmCIF and PDB text, not BinaryCIF.

## 6. The interface

The map fills the window, and the bar, the role key, the zoom controls and a chosen protein's panel float over it. The bar finds proteins by any name on record, regions and roles; “/” and Cmd+K or Ctrl+K open it. It does not answer questions yet. At whole-map zoom, point sizes and label spacing reveal the neighbourhoods. The panel leads with the gene, its role and what UniProt says the protein does, marks the ten closest as predicted, and keeps the sources one step away. On a phone it is a sheet with three heights. A direct link restores the protein, or the reason it has no place, with the roles and the part of the map. What the map is, its limits, the unplaced proteins, the groups and the sources are behind the “i” in the bar. Everything is reachable by keyboard. The individual protein page opens from the panel and works with graphics disabled. It leads with curated function. A reader can rotate and zoom a model, select a fragment or highlight an eligible sequence feature. Its redesign is the step now under way.

On a phone, the walkthrough's panel takes about half of the screen and the map the rest. Previous and Next stay within reach while the explanation scrolls. Its two steps use the same focus command as the atlas. The evidence panel identifies the protein record, UniProt edition, source files and the position or missing-position entry used for the answer.

**The bar the owner set: clean, fast, modern.** What that means here:

- **Fast** is measured, and kept in CI where it can be: first-load JavaScript within 150 KB gzipped; the whole map on screen within 1.5 s on an ordinary connection; 60 frames a second with every protein drawn; a response to any action within 100 ms; search within 30 ms.
- **Clean** is the eight rules in the plan's section 3.6: the view is the page, colour belongs to the data, words are about biology, tables for tabular things, motion that explains and stops under reduced motion, keyboard first, a flat labelled map.
- **Modern** is not a look to copy. It is current, restrained, well typeset, right from 360 to 2,560 pixels in both themes, with one command bar that searches, acts and asks. Survey what good tools look like now and choose the component and motion layers deliberately, with the bundle budget in mind; nothing here is locked in beyond React and Tailwind.
- **Honest** stays: every value says what kind of thing it is, and the limits of the map are on screen.

**How to judge it.** Look at it. Every interface step ends with the lead viewing the page at 1440 by 900 and 375 by 812 in both themes, and showing the owner. The owner's reaction is a real input; show early and often. Lighthouse, an accessibility audit and the budgets are floors, not the goal.

## 7. Think before you build

The plan is a proposal by the previous lead, not a contract. The fixed points are section 2, the hard rules in `AGENTS.md`, and what has been verified. The rest is open, and the owner wants it questioned.

Before starting a phase, spend a bounded effort, an hour and not a day, on what has changed: tools, libraries, models, and projects like this one. The broad survey is in `reports/`, dated 2026-11-25. Decision 14 revisits the interface and delivery order. Reopen the other choices when their work starts:

- **The order of work.** Section 4 sets the next test. Revisit the data order when readers identify a question the current release cannot answer.
- **The component layer.** The reading layout uses the existing search, browser controls and CSS. Reconsider a library if an interaction needs behaviour these cannot deliver reliably.
- **The renderer.** three.js on WebGL 2 is comfortable at 20,000 points. The full-atlas spike and production camera path supported keeping WebGL2. Points and backbones need at most two draws. Revisit the backend if measurements on other hardware show a shortfall.
- **The map.** It keeps about half of each protein's ten nearest neighbours. A newer layout method or a newer protein model might do better, and could place the 105; the comparison code exists in `forge/`.
- **Querying in the browser.** The plan assumes DuckDB compiled to WebAssembly for the tables. Is that still the best trade against its size?
- **The host.** Cloudflare was chosen and nothing is deployed, so changing costs little today. The needs are: static files with byte ranges, one small function, under $20 a month.
- **The Guide.** The plan assumed one vendor's model. Choose the model when Phase 6 starts, behind an interface that does not care which; keep the rule that code, not the model, checks every sentence against its evidence.
- **Demand.** Nobody has yet asked for walkthroughs. The owner has not yet had the five conversations with possible users that the plan asks for. Phase 5's test and its stop rule exist for this; do not skip them.

**To change course:** write a decision record in `docs/adr/` that supersedes the old one, update this file, and tell the owner in a few lines what changed and why. `docs/adr/README.md` lists them. A change to a fixed point needs the owner.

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

**From 2026-12-21 the lead is Claude Opus 5.6 in Claude Code, and each step runs in a chat of its own that the owner can open** (from 2026-12-19 to then the lead was Claude Opus 5.5 and the workers its subagents). Each chat works in its own git worktree under `.claude/worktrees/`, on its own branch and with its own ports (`GC_DEV_PORT`, `GC_PREVIEW_PORT`; `docs/commands.md`). A worker commits on its branch and never pushes. The lead verifies the branch, merges it into `v2` and pushes. Each worker clones the lead's ignored build folder with `cp -cR` and never writes into the lead's checkout.

**Where the tool has subagents, they are the workers.** In Codex a subagent inherits the lead's model and reasoning level unless told otherwise, so name both when delegating, or the routine work runs at the lead's price.

**Two sessions never write to one checkout at once.** Run steps one after another, or in parallel only in separate worktrees or clones on files that do not overlap.

**Handing over again.** Stop each worker with a request to write `docs/build/reports/<step>-paused.md`; save anything unfinished; bring sections 3, 4 and 11 of this file up to date; and give the owner a fresh copy of the lead's starting prompt, [`docs/build/prompts/lead.md`](docs/build/prompts/lead.md).

## 9. What the owner has allowed, and what waits on the owner

**Allowed, both on 2026-11-25:** pushing branch `v2` and opening pull requests; downloading about 8 to 10 GB of public scientific datasets into the ignored `build/` folder. The licence (Apache-2.0 for code, CC BY 4.0 for data) is confirmed.

On December 21 the owner asked the lead to plan and check but not to build: every feature, fix, check or piece of research goes to a chat of its own, with a prompt the lead writes. The owner then had round one started (section 4), approved both of its merges, on December 21 and 22, had round two started on December 22, and approved the map screen's look that day and its merge on December 23. On December 23 they also approved the protein page's look and the merge of the steady browser tests and the stories report. On December 19 the owner handed the lead role to Claude, allowed it to use subagents and further sessions, and asked it to plan and carry out the interface phase. The limits above and below still hold: no merge into `main`, no deployment, no account and no purchase without the owner. On December 2 the owner chose the structure viewer. On December 3 the owner prioritised neighbourhood shapes and curated protein pages, independently of reader sessions.

On 2026-12-02 the owner approved one public staging deployment of the 200-protein sample from `v2` commit `94ddd34`. The owner starts and approves it, by the [setup guide](docs/runbooks/first-deploy.md); no agent starts or approves a Deploy run. The lead then checks the public BRCA1 preview and gives the owner the link to send to themselves in Slack.

**Not allowed without asking:** merging into `main`, deploying, creating accounts, entering credentials, buying anything, changing repository or machine settings, pushing any branch but `v2`, downloads much larger than the above.

**Waiting on the owner:**

| What | Needed for |
|---|---|
| Follow the [setup guide](docs/runbooks/first-deploy.md), about 30 minutes: the Cloudflare account with R2 and its buckets, a token, and a GitHub environment that holds the two secrets and asks for the owner's approval. The secrets go into that environment, never into the repository's own. Round one and the map screen are merged, so a newer commit than `94ddd34` can be approved first | The approved sample deployment and Slack preview test |
| Give a biologist the [sample reading copy](docs/build/visuals/offline-walkthrough/p53-titin-sample-b52f02eab451.html). Ask them to check the sources, the distinction between a curated sequence and a predicted position, and how the text explains a missing dot. Before launch, also review the ten colour classes and group naming. Send corrections or explicit acceptance. | Scientific review of the first walkthrough, then launch |
| Invite five likely users, including at least two people who teach biology. Use the [15-minute session guide](docs/runbooks/reader-session.md) and return anonymised observations of explanations, source use and next questions. A shared screen or local copy works. The ten-reader demand test comes later. | Choosing the next walkthrough and the data it needs |
| When considering a guide or a richer molecular viewer, spend two hours trying AtlasAI (Human Protein Atlas), ESM Atlas and PlayMolecule’s Speak to a Protein. Bring back a task each helps you do better, with an example. | The original plan’s hands-on comparison, alongside the reader sessions |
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
| `infra/`, `.github/workflows/` | Cloud resources as code; CI, publishing by hand and the full data build |

## 11. Handoff

**Round one, the map screen and the steady browser tests are merged, and the protein page is being built, 2026-12-23.** The owner ended the pause of 2026-12-19, had both rounds started and approved every merge. `publish-by-hand`, `names-search-updates`, `map-screen`, `steady-browser-tests` and the research for the walkthroughs are verified, merged and pushed. `protein-page-design` is being built in its own chat and worktree. The owner has approved its look. **The owner then had all work paused, on the evening of 2026-12-23: nobody resumes before they say so.** Left for the protein page, which its chat finished at `c39818d` on `claude/protein-page-38a0f2`: `v2` merged into that branch, one last full run on the result, and the lead's own check. Whoever takes over checks its branch as section 8 says, merges it into `v2` when the owner agrees, records it and pushes. Round three waits for the owner's word and for their choice of three stories. The branches `claude/publish-by-hand-45d362`, `claude/names-search-updates-285e78`, `claude/map-screen-6a04e7`, `claude/relaxed-kapitsa-2feb94`, `claude/musing-mcnulty-d11b9b` and `worktree-agent-a27df8ccb10b64c91` are wholly contained in `v2` and exist only on the owner's machine, with their worktrees. The editions before the data step (`c0f0aaaa…` and `e32a941a…`) are kept in the lead's ignored `build/previous/`, to try old links against. The three design prototypes are in its `build/design/prototypes/`.

Start with sections 3 and 4 and the [December 3 verification record](docs/build/STATUS.md#map-shapes-and-curated-protein-pages-2026-12-03). Run `corepack pnpm dev:full` for the p53 neighbourhood in the recording. The offline sample has a different neighbourhood. The owner is arranging reader and biologist feedback and will say when the staging setup is done.

### Historical pause of 2026-11-29

The notes below describe the November pause. The v6 archive has since been pinned and read, so the download cache is now about 5.4 GB. The current implementation is in `forge/src/forge/structures/`. Sections 3 and 4 carry the current status and plan.

**What was stopped.** The worker on step 2B, about fifteen minutes in, during design; it wrote [`docs/build/reports/phase-2b-paused.md`](docs/build/reports/phase-2b-paused.md). The local development server. Nothing else was running: no scheduled jobs, no other workers.

**What is saved where.**

- Everything verified is on `v2` and pushed.
- Step 2B's three unfinished modules, about 900 lines, are in the repository as a patch, [`docs/build/wip/phase-2b-structures.patch`](docs/build/wip/phase-2b-structures.patch). The patch preserves an untested draft for historical reference. The checked implementation supersedes it.
- **Only on the owner's machine,** in the ignored `build/` folder: the pipeline's download cache (about 250 MB, fetched again automatically from `forge/downloads.lock.json`) and the AlphaFold DB archive for step 2B, `build/forge-cache/incoming/afdb-human-v6/UP000005640_9606_HUMAN_v6.tar`. The download finished at the pause: 5,177,506,304 bytes, as the server reports; SHA-256 `1de6f3d7df0373be7d49e61cb4a9eb501b0a2216aeec262471812fac9faeeaa6`, computed once; the tar lists cleanly to its end with 47,172 members, a model in mmCIF and in PDB for each of 23,586 predictions, which is the count AlphaFold DB publishes. By file name alone, 20,288 of the 20,429 reviewed proteins have a model in it and 141 do not; 215 proteins come as fragments. No model has been opened or compared with its protein's sequence yet. It is not yet pinned in the lock. An agent working elsewhere fetches it from `https://ftp.ebi.ac.uk/pub/databases/alphafold/latest/UP000005640_9606_HUMAN_v6.tar`; expect an hour or more.
- Also only there: two local backup refs, `refs/backup/pause-2026-11-25` and `refs/backup/pause-2026-11-29`, holding the working tree at each pause. And Docker Desktop, which an earlier step started for OpenTofu and which is still running with no containers; quit it if it is not wanted.
