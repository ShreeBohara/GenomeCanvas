STATUS: DONE
Exit criteria: 13 of 13 passed
Commits: dd9eead..67f2902 on v2 (11 commits), then this report's commit. Pushed after `check:all` passed in a fresh clone of 67f2902; CI run 46349460163 (push) and 46349462312 (pull request) green on 67f2902; Lighthouse in CI: performance 72 to 75, accessibility 100, best practices 100, SEO 91.

## Exit criteria

"Fresh clone" means `git clone --branch v2 <this repository> <scratch>/clone` at 67f2902, with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`, Node 20.19.0, uv 0.11.29, Python 3.12.8, macOS on an Apple M3 Pro. "Software GL" means the end-to-end tests' headless Chromium with SwiftShader; "real GPU" means `scripts/measure.mjs`, Chromium on Metal.

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Fresh clone: install, `check:all` exit 0 | Pass | `corepack pnpm install --frozen-lockfile` → `Done in 2.8s using pnpm v10.34.9`; `(cd forge && uv sync --frozen)`; `corepack pnpm e2e:install`; `corepack pnpm check:all` → exit 0 in 72.7 s. Output includes `Tests 109 passed` (protocol), `21 passed` (ui), `42 passed` (engine), `70 passed` (query), `100 passed` (web), `First-load JavaScript: 107.7 KB gzip, within the 150.0 KB budget.`, `220 passed in 27.20s` (pytest), `checks: 57 passed, 0 failed` (twice: `check:py` and `check:e2e` each build `atlas-sample`), `40 passed (11.1s)` (Playwright). In the same clone: `corepack pnpm deploy:dry-run` exit 0 (`Total Upload: 71.83 KiB / gzip: 20.05 KiB`, `env.RELEASES (genomecanvas-releases-staging)`); `actionlint` exit 0 |
| 2 | No reader or writer of `release/0`, `points/0`, `protein-index/0` outside `docs/` and reports | Pass | `git grep -n -E "release/0\|points/0\|protein-index/0" -- . ':!docs'` prints five lines: one sentence of `CLAUDE.md` saying the app reads `release/1` only; `forge/src/forge/pipeline/manifest.py: MANIFEST_FORMAT = "table-release/0"` (the table release, a different format the pattern matches as a substring); and three cases in `packages/query/src/manifest.test.ts` that assert the reader **refuses** each retired format. No code reads or writes them. `git grep forge.skeleton` → only `CLAUDE.md`'s "gone" and the retired-format note in `docs/formats/points-v0.md` |
| 3 | On `atlas-sample`: instances equal the placed count (195, not 200); the five unplaced with reasons | Pass | `e2e/atlas.spec.ts › draws one instance per placed protein, and none for the proteins without a position` reads the built release from disk, checks 195 < 200 and that the canvas reports `data-instances="195"`; `e2e/reader.spec.ts › states the unplaced proteins and each one's reason` opens "5 proteins are not on the map" and finds each of the five accessions with its `reason` sentence, and no reason code on screen |
| 4 | On `atlas-full`, this machine: instances, draw calls, frame time, time to map and to names, DOM nodes, search p95 | Pass | Instances **20,324**; draw calls **1**; real GPU median frame **16.7 ms** (the display's refresh) and **6.8 ms** to draw and wait for the GPU; first paint of the map **94 to 114 ms** and names **116 to 144 ms** after navigation (production build, local, no throttling); under Lighthouse's slow 4G **6.0 s** and **23.2 s** (uncompressed, see 9); DOM nodes **233** (265 with a protein focused, 1,716 with the groups table and unplaced list both open); search 95th percentile **2.37 ms** over 60 queries × 20 runs. Details below |
| 5 | Find TP53: focused, address changes, reload restores, Back undoes | Pass | `e2e/commands.spec.ts › finds TP53 from the keyboard: focused, in the address, restored on reload, undone by Back` (types into the find box, Enter, `?focus=P04637`, heading TP53, UniProt link, reload, Back → no focus); the same on `atlas-full` in `e2e-full/full.spec.ts` |
| 6 | Find titin (Q8WZ42): not on the map, the release's reason | Pass | `e2e/commands.spec.ts › finds titin: it is not on the map, the release says why, and the camera stays`: "Not on the map." and the release's sentence ("Longer than 12,000 residues. UniProt computes no embedding for sequences this long, so this protein has no place on the similarity map."); the camera attribute is unchanged 500 ms later. Same on `atlas-full` |
| 7 | An address with an identifier not in the release is rejected in plain words; nothing focused | Pass | `/?focus=P99999` → "No protein with the identifier P99999 is in this release, so nothing is focused." and no focused panel; `/?focus=describe` → "“describe” is not a UniProt accession, such as P04637, so nothing is focused." |
| 8 | The palette's closest pair under each simulated deficiency, both themes | Pass | Light: normal 15.4, protanopia 11.5, deuteranopia 12.2, tritanopia 14.7. Dark: normal 13.4, protanopia 10.9, deuteranopia 10.4, tritanopia 12.3 (CIEDE2000). Pairs below |
| 9 | Sizes: first-load JavaScript, the engine chunk, what the first paint downloads | Pass | First load **107.7 KB** gzip (was 99.6); engine **133.2 KB** gzip, 537.3 KB raw. The first paint downloads the shell, its CSS, the engine, the manifest and the points: **410,820 bytes gzipped** (107,686 + 4,316 + 132,651 + 5,536 + 160,631), **1,094,653 bytes** as measured locally, where nothing is compressed. None of the second stage is downloaded before the paint |
| 10 | The accessibility audit passes; what a keyboard-only reader can and cannot reach | Pass | `e2e/atlas.spec.ts › passes an automated accessibility audit, with every panel open` (a protein focused, the unplaced list open, the groups table open, the find results open) → no violations (axe-core 4.14.1). Reach below |
| 11 | At least five mutations seen to fail, then restored, including the five named | Pass | Ten, below |
| 12 | The page at 1440×900 and 375×812 in both themes, in words, with what looks wrong | Pass | Below |
| 13 | Tree clean, small commits, CI green for the last pushed commit | Pass | `git status --short` empty; 11 commits, one concern each; CI run 46349460163 on 67f2902: success, 5 of 5 jobs (TypeScript, Python, OpenTofu, pipeline and end-to-end, Lighthouse); pull request run 46349462312 the same; CodeQL success. This report's commit gets its own run, given in my reply. Deploy (deploy step skipped, no secrets) and Preview succeeded. `git diff f302002..HEAD` adds no local path or user name |

### 4. The whole proteome on this machine

`corepack pnpm forge:full` (downloads already in `build/forge-cache/downloads/`, nothing fetched): `checks: 57 passed, 0 failed`, `wall time 62.5 s`; the five data files have the hashes the 2D report gives (`points.ba8903572bf7ba61.bin`, `proteins.3b3d50e5a2b2de4c.json`, `groups.6a6ae2610fab2446.json`, `unplaced.1098a962a3acd6f4.json`, `vectors.29bb9803a69f68fa.bin`).

`corepack pnpm e2e:full` → `8 passed`. It loads `atlas-full` into local R2, builds the app with `VITE_RELEASE_BASE_URL=/release/atlas-full/` and runs `apps/web/e2e-full/`. Its measurement lines:

```
atlas-full in this browser: {"mapPaintedMs":94,"namesReadyMs":122,"domNodes":233}
atlas-full, no throttling: {"mapPaintedMs":114,"namesReadyMs":144,"beforePaint":{"files":["index-DzUuFXgO.js","index-DdL2JFtJ.css","engine-B-lbkPXS.js","manifest.json","points.ba8903572bf7ba61.bin"],"transferBytes":1094653,"bodyBytes":1093153},"allTransferBytes":4504275}
atlas-full, slow 4G: {"mapPaintedMs":5998,"namesReadyMs":23241,"beforePaint":{...same five files...},"transferBytes":1094653}
```

Times are `performance.mark` entries (`gc:map-painted` on the first frame with instances, `gc:names-ready` when the second stage is checked) from navigation start, software GL, `vite preview` serving the production build and the Worker. Slow 4G is CDP's `Network.emulateNetworkConditions` with Lighthouse's mobile profile (1.6 Mbit/s, 150 ms) and the cache off. Locally neither `vite preview` nor the Worker's release route compresses, so these are uncompressed bytes; Cloudflare compresses at the edge, which cannot be measured without an account.

Frame time, with `corepack pnpm dev:full` serving and `node scripts/measure.mjs 0 600` (no repeat: the release as it is):

```
"renderer": "ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)",
"viewport": "1440x900 CSS px at 2x", "instances": 20324, "rows": 20429, "frames": 600,
"medianFrameMs": 16.7, "medianRenderMs": 6.8,
"counters": { "instances": 20324, "drawCalls": 1, "triangles": 40648 }
```

Search, `corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source scripts/measure-search.ts` (Node, the full index): `"proteins": 20429, "queries": 60, "runsEach": 20, "indexBuildMs": 24.3, "medianMs": 1.836, "p95Ms": 2.365, "maxMs": 7.371`. The 60 queries are gene symbols, accessions, words, fragments and misses, listed in the script.

DOM nodes: 233 on the default page (`e2e-full`); 265 with TP53 focused and 1,716 with the groups table (135 rows) and the unplaced list (105 entries) both open (counted in the dev server). Phase 1's hidden table would have been a row of five cells for each of 20,429 proteins.

### 8. The palette

`corepack pnpm --filter @genomecanvas/web exec tsx ../../packages/ui/scripts/palette-report.ts`:

```
light theme
  normal        closest: signalling_molecule #968d0a and receptor #d7b92f, CIEDE2000 15.4
  protanopia    closest: immune #ba6b68 and other #7e8085, CIEDE2000 11.5
  deuteranopia  closest: gene_regulation #b22263 and other #7e8085, CIEDE2000 12.2
  tritanopia    closest: immune #ba6b68 and gene_regulation #b22263, CIEDE2000 14.7
dark theme
  normal        closest: signalling_molecule #acae22 and receptor #edd867, CIEDE2000 13.4
  protanopia    closest: gene_regulation #f2508f and not_classified #64666b, CIEDE2000 10.9
  deuteranopia  closest: gene_regulation #f2508f and other #a8aaae, CIEDE2000 10.4
  tritanopia    closest: signalling_molecule #acae22 and other #a8aaae, CIEDE2000 12.3
```

Chroma: the eight hues 34.7 to 68.5 (light) and 35.8 to 67.8 (dark); "Other" 3.0 and 2.3, "Not classified" 2.2 and 3.1. Simulation is Machado, Oliveira and Fernandes (2009) at severity 1 in linear sRGB; distance is CIEDE2000, whose implementation matches six of Sharma, Wu and Dalal's published test pairs to four decimals (a test). `tokens.test.ts` holds both themes to a closest pair of at least 10, ten different colours, the greys under chroma 6 and the hues over 25, and dark-theme marks at 3:1 against the page.

How it was chosen: a scratch optimiser (not committed) maximising the smallest CIEDE2000 distance over the four visions, with lightness and chroma bounds per theme, started from Paul Tol's muted scheme (light) and from the light result's hues (dark), so each class keeps its colour family across themes. Tol's published schemes, with two greys added, reached only 7 to 8 under simulation; unconstrained optimisation reached 17 to 19 with near-black and garish colours. The greys are what limits it: the closest pairs are mostly a hue against a grey.

### 10. Keyboard

A keyboard-only reader can: Tab to the find box, type, move through results with the arrow keys (the count is announced), Enter to focus; Tab to the UniProt link of the focused protein and to "go to" buttons for the same gene's placed protein; open the unplaced list (a button) and focus any of its proteins; open "How far to trust this map" and the groups table (disclosures); follow each licence link; Tab to the map, where the arrows pan, plus and minus zoom, zero fits, the protein nearest the centre is read out, and Enter focuses it; use the three zoom buttons. Back (the browser's own shortcut) undoes a focus.

They cannot: get the hover label (pointer only; the centre announcement replaces it); read group names on the map (hidden from assistive technology; the groups table is the alternative); reach an arbitrary protein on the map except by panning it to the centre (search is the intended way); dismiss a focus except by Back. There is no skip link to the map; it is the first focusable region after the panel.

### 11. Mutations

Each applied to committed code, seen to fail, then restored with `git checkout` and the suite seen passing again. A first attempt at mutation 3 used `false && …`, which does not compile, so `build` failed and the browser tests ran the previous `dist` and passed; I rewrote it so it compiles and checked `build`'s exit code for every browser-test mutation after that.

1. **A row without a position drawn anyway.** `compactPlaced` keeps every row as an instance. `placed.test.ts`: 2 failed (`expected [ 1, NaN, 3, NaN ] to deeply equal [ 1, 3 ]`); browser: `Expected: "195" Received: "200"`.
2. **A row with one NaN coordinate accepted.** `decodePoints` without the half-placed check. `points.test.ts`: 3 failed (both shared half-placed vectors, and infinity beside NaN).
3. **A command with an unknown identifier applied.** `validateCommand` skips the release check for proteins. `commands.test.ts`: 2 failed; browser: the refusal sentence never appears.
4. **A group without a label given one.** The map's labels fall back to the group's first term or "Group N". Browser: `Expected: 21 Received: 85` labels.
5. **The index accepted in a different order from the points.** The order check reduced to a repeat check. `release.test.ts › refuses an index in a different order from the points` failed; the release was still refused, by the colour-class cross-check, because the swapped rows differ in class in that fixture.
6. **A q-value stored as 0 shown as 0.** `search.test.ts`: `Expected: "below 1e-300" Received: "0"`.
7. **Two classes given one colour** (immune set to gene regulation's crimson). `tokens.test.ts`: 2 failed (ten colours; closest pair).
8. **The second stage asked for before the paint.** `useRelease` starts it at once. Browser: `Expected: >= 291.3 Received: 201.2` (request start against the paint mark). The earlier form of this test, "the index is not among the files finished before the paint", passed under this mutation, because the large file finished later anyway; it was replaced.
9. **Reduced motion ignored.** The engine always animates. Browser: 12 cameras recorded where 2 are expected.
10. **The flight's clock started at the call** (the bug described under What we learned). Browser: red in 2 of 3 runs (`Expected: >= 3 Received: 2`); the bug only shows when the first frame is late, so the test catches it often, not always.

### 12. The page

Checked in the preview pane with the dev server, on `atlas-full` and `atlas-sample`.

**1440×900, dark.** The panel is a 320 px column on the left, scrolling inside itself: title, the line saying 20,324 of the 20,429 reviewed human proteins are placed by sequence similarity, the find box, the unplaced count, "How far to trust this map" open with the release's four limit sentences, the legend with counts, the groups table (closed) and the sources. The map fills the rest and is fitted beside the panel; about 45 group names show at the whole-map zoom without overlapping, re-placed as the view zooms. Zoom buttons bottom right.

**1440×900, light.** The same layout. Zoomed in on TP53, points are clear and the focused point carries a ring.

**375×812, light and dark.** The panel is a band across the top half, scrolling inside itself; the map is fitted into the lower half and its labels stay out of the band. Focusing titin shows its entry in the band.

What looks wrong, or could be better:

- **Light theme, whole-map zoom:** 20,324 discs with dark outlines read as a heavy, muddy mass; points do not shrink when zoomed out. Better from close up. The point style is Phase 3's and the palette Phase 4's.
- **375 px, whole map:** the map gets half the screen and is a dense blob of overlapping discs; little can be told apart until zoomed. The panel band takes the other half; there is no way to collapse it.
- **Repeated group names:** "Signal" labels three groups, "Coiled coil" and "Transmembrane helix" two each. That is the release (each group's most distinctive annotation), but a reader may take them for one group.
- **The method sentence** reads "laid out by t-SNE, cosine, perplexity 50, PCA initialisation": the release's own words, accurate and technical (see What the release lacks).
- **Long labels** ("DNA-binding transcription factor activity, RNA polymerase II-specific") take a lot of room and push shorter neighbours out.
- **In the dev server only**, the first paint takes about 10 s because Vite compiles three.js on demand, and the names wait for the paint; the production build paints in about 0.1 s.

## What was built

**A. Reading the release (`packages/query`).** `parseManifest` reads `release/1` only: `row_count`, `placed_count` (not above the rows), the classes, `limits`, `sample`, `sample_notice`, the map's method and measured neighbour share (`map.layout.compared[chosen].neighbours_kept_at_10`, which must be 0 to 1), each source's name, version, licence, https licence address and attribution, and the four files the app reads. `listReleaseFiles` lists every file, for the upload command. `decodePoints` reads version 1 only: NaN in both coordinates is no position, one NaN is `half_placed`, infinity `non_finite`, and the placed count must equal the manifest's. `parseProteinIndex` (strictly increasing accessions, nullable symbol and name, score 1 to 5, length, group), `parseGroups` (a label needs a term behind it; p and q within 0 to 1) and `parseUnplaced` (rows in order). `loadMap` fetches the manifest and points only; `loadDetails` fetches the other three and `checkDetails` refuses the release unless: the unplaced count is `row_count − placed_count`; every unplaced entry names a row without a position, with the index's accession; every same-gene protein is placed; group is null exactly for unplaced rows; the index's class equals the points'; every group exists and its size equals its members. `createProteinSearch` ranks exact symbol or accession, symbol prefix, name word prefix, then substring. `formatProbability(0)` is "below 1e-300".

**B. Drawing (`packages/engine`, `packages/ui`).** `compactPlaced` builds the instance buffers from placed rows only, with maps both ways; picking returns rows, `project` is null for unplaced rows, and the fit ignores them. `focusRow` moves the camera to a row in 360 ms (clock from the first frame), jumps under reduced motion, and returns false for a row without a position. `setInsets` makes the fit and focus aim at the part of the canvas the panel leaves uncovered. `placeLabels` places group names greedily, largest group first, skipping any that would overlap another, leave the uncovered area or cover the focused protein. In `packages/ui`: ten class tokens keyed by class id, the colour-vision simulation and CIEDE2000, and the report script.

**C. Commands (`packages/protocol`, decision record 13).** `Command = { type: "focus"; entity }`, `validateCommand(input, catalogue)` returning a typed refusal, pure `reduce`, `dispatch`, `proteinCatalogue`. In the app, `useView` is the one path: an interaction validates, then writes the command to the address; the view is the reducer applied to the address's validated command; nothing is applied until the names arrive to check it against.

**D. The page (`apps/web`).** `WhatThisIs`, `Trust`, `Legend` (placed counts from the points), `Sources`, the sample notice, `Find` (a WAI-ARIA combobox), `Focused` (each value with its kind in words; the annotation score as how much is recorded; the group's label as its most distinctive annotation), `Refused`, `UnplacedList` (rendered when opened; reasons and same-gene links), `GroupsTable` (rendered when opened; name or "No name", size, terms with count and q). The second stage starts on the first painted frame; if it does not arrive the map stays and "Try again" reloads only it; if it arrives damaged or disagreeing, the whole release is refused. A release with a class id this interface has no colour for is not drawn, with a sentence saying why.

**E. Delivery.** `dev`, `check:e2e`, CI, Lighthouse, deploy and preview build `atlas-sample` with `forge:sample`; `release:local` loads it as release `atlas-sample`, the app's default. `dev:full`, `release:local:full` and `e2e:full` (with `playwright.full.config.ts`) for `atlas-full`, local only. `scripts/measure.mjs` takes a repeat count of 0 by default; `scripts/measure-search.ts` is new. `forge.skeleton`, the version 0 writer, their tests and `forge/fixtures/v1/` are gone; the servability check moved to the atlas test; `forge/sources.yaml`'s AlphaFold DB note no longer points at the fixtures. `points-v0.md` is marked retired. README, `CLAUDE.md` Commands, the repository map, the first-deploy runbook and the decision-record index updated; `.claude/launch.json` gained `web-full`.

## Choices that differ from the work order or the plan, or that it left open

1. **"Load after the map is on screen" taken literally.** My first version started the second stage when the points had decoded; on the full data the groups and unplaced list then finished before the first paint, and under slow 4G the 3.2 MB index competed with the engine chunk. Starting it on the first painted frame moved the slow-4G first paint from 8.1 s to 6.0 s.
2. **A second stage that arrives damaged refuses the whole release**, not just the names: if the files disagree, the points may be what is wrong. One that does not arrive leaves the map up with "Try again".
3. **The palette is keyed by class id**, so "Other" and "Not classified" can be held to grey by a test, and an unknown id refuses the map rather than borrowing a colour.
4. **The upload command uploads every file a manifest names**, the vectors included, while still refusing a manifest the app cannot read. Without this it refused the atlas folder ("vectors … is not named by the manifest").
5. **The engine learned about the panel** (`setInsets`): without it the fit, the focus and the labels used the whole window and labels slid under the panel.
6. **No unfocus command.** Back and the empty address return to the initial state (decision record 13).
7. **The skeleton's servability test moved** into `forge/src/forge/atlas/test_atlas_build.py` rather than being deleted with it; it is the one forge change beyond the removals and the shared vectors.
8. **The release's Forge fingerprint changes.** Removing Forge source files changes `tables.code_fingerprint` in both atlas manifests; every data file is byte-identical to `HEAD`'s before this step (checked by building `atlas-sample` in a clean clone of f302002 and diffing).
9. **No new runtime dependency.** Python tests: 220, from 246 (the skeleton's and version 0's tests removed, four added).

## What the release lacks

Nothing blocked a requirement; the app shows words of its own where the release has no field, and I list them so they can move into the release.

- **Which kind each index field is.** The release says the map is predicted (`map.kind`), but not that the name, length, class and annotation score are curated; the kind sentences for those are typed in `apps/web/src/focused.tsx`.
- **A plain sentence for the method.** `map.layout.method` is technical ("t-SNE, cosine, perplexity 50, PCA initialisation").
- **A short name per source** for a compact attribution line; the full name is shown.

## Versions pinned

None. No dependency was added or changed.

## What we learned

- **A motion timed from the moment it is asked for can vanish.** The camera's 360 ms move measured time from the `focusRow` call. When React re-rendered after a focus, or the tab was in the background, the first frame came 400 to 900 ms later, every frame computed t = 1, and the camera jumped. Found only because the reduced-motion test passed when the engine was made to ignore reduced motion; the tests now record every camera frame, and the clock starts at the first frame.
- **The order of downloads matters more than their size on a slow line.** Moving the second stage after the paint cut the slow-4G first paint by a quarter without changing a byte.
- **Locally nothing is compressed.** The first paint is 1.09 MB as served here and 411 KB gzipped; the names file is 3.2 MB raw and 519 KB gzipped (23 s against about 3 s on slow 4G). Whether the deployed `/release/` route is compressed has to be checked on the first deployment.
- **The greys are the hard part of a colour-blind-safe palette.** With eight hues and two neutrals, the closest pairs are mostly a hue against a grey; published schemes reach only about 7 CIEDE2000 once two greys are added.
- **Playwright reads the packages' built `dist`, not their sources.** A mutation that fails to compile leaves the old `dist` in place and the browser tests pass. Check `build`'s exit code before trusting a green browser test.
- **Lighthouse performance in CI fell slightly**, 72 to 75 from 1C's 74 to 79 (software rendering on a shared runner, a warning below 90 and not a failure): the shell grew by 8 KB gzipped and the page now renders the panel.
- **The sample exercises neither a q-value stored as 0 nor a same-gene link** (none of its five unplaced proteins shares a gene with a placed one). Both are tested on the full data only (`e2e:full`, local) and by unit tests; CI does not see the same-gene link in a browser.
- **Groups often share a name.** Three groups are labelled "Signal"; the label is a group's most distinctive annotation, not its identity.

## For the next steps

- **Publishing (2F):** check `Content-Encoding` on the deployed `/release/` route; if the bucket's files are served uncompressed, store them compressed or compress in the Worker. Consider splitting the index of names for the first search.
- **Phase 3:** points that shrink or fade at the whole-map zoom, especially in the light theme and at 375 px; a way to collapse the panel on a phone.
- **Phase 4:** the visual language for the four kinds, the palette's refinement, labels that disambiguate groups with the same name.
- **Phase 5:** an unfocus or undo command, Trails, a skip link.
- **The sample:** if `forge sample select` gains a rule to include a gene's second protein next to its placed one and a group with a q-value below the smallest double, CI would exercise both in a browser. That is a Forge change, outside this step.

## Blocked on the owner

Nothing in this step.

## For the orchestrator to verify

1. The ten colours and the floor of 10: a judgement, documented, with the numbers above.
2. The kind sentences in `focused.tsx` and the wording of "How far to trust this map": words of mine, not the release's.
3. `e2e:full` and the measurements need `forge:full` on a machine with the downloads; they are not in CI by design.
4. The slow-4G figures are uncompressed and local; the deployed figures will differ.

## Ideas outside this order

- Put each field's evidence kind and a plain-language method sentence into the release, so the app types no claims of its own.
- A `?focus=` for a group, once groups have identifiers in the entity vocabulary.
- Lighthouse on `atlas-full` locally, beside the CI run on the sample.

## After verification

The orchestrator verified 3c9f8d1 and asked for five fixes. Commits a433fc4..f3b87ca, then this section's commit.

1. **Figures read, not typed.** `apps/web/e2e/figures.spec.ts` serves the page a release built from the sample's first 64 rows (62 placed, 2 unplaced), with the measured share set to 0.271, a method, four source fields, two limit sentences and a notice that no real release has, every file consistent so the cross-checks accept it (`e2e/altered-release.ts`). Three tests check the counts (instances, the "of the" line, the unplaced count, each legend count, the number of groups), the share, method, limits and notice, and each source's name, version and licence. Each of eight values typed into the app, built with `build` exit 0, then failed `figures.spec.ts` (1 failed, 2 passed each time) and was restored: the share as `53%`; the counts as `195 of the 200`; the unplaced count as `5`; the method as the real method string; the source version as `2026_04`; the licence as `CC-BY-4.0`; the limits as the real four sentences; the sample notice as the real sentence.
2. **Find ranks a whole-name match first after an exact symbol or accession.** On the full data: insulin → INS first (then INS-IGF2, IGF2BP3, IRS4, INSIG1); huntingtin → HTT; leptin → LEP; rhodopsin → RHO. A unit test; with the new rank removed it fails.
3. **A tab hidden when the map is ready loads its names at once** (and on a later `visibilitychange` to hidden); a visible page still waits for the paint, and the test that the second stage starts after the paint is unchanged. New browser test: hidden, with no animation frame ever delivered, `/?focus=P04637` shows TP53 and enables find. With the fix removed: `toBeEnabled() failed`.
4. **No `as never`.** `rowOfAccession` in `packages/query` checks the string is an accession before the lookup; used in `focused.tsx` and twice in `use-view.ts`.
5. **Wording.** `?focus=A&focus=B` now arrives as two identifiers (the router keeps the repeated key), and the vocabulary refuses it as `several_entities`: "2 proteins were named, and a focus takes one, so nothing is focused." (with that refusal removed, the browser test got "No protein was named"). The refusal test uses P00698, chicken lysozyme C, which no human release can hold, with a comment saying so.

Tests now: 344 TypeScript (protocol 110, ui 21, engine 42, query 71, web 100), 220 Python, 45 browser on `atlas-sample`, 8 on `atlas-full`. `corepack pnpm check:all` exit 0 locally at f3b87ca (54 s); first-load JavaScript 107.9 KB gzip; `e2e:full` 8 passed.
