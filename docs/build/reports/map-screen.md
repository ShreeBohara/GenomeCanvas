STATUS: DONE
11 of 12 exit criteria passed. Not met: 12, because four of the commits are not small. Criterion 1 passed with the full edition's loading step left out, as the lead asked.

Branch `claude/map-screen-6a04e7`, cut from `v2` at `7b2e38d`. Commits: `7b2e38d..bd66207` (26 commits), then this report's commit, whose hash is in my reply. Nothing was pushed. Pictures: [`docs/build/visuals/map-screen/`](../visuals/map-screen/README.md).

## What changed

**The map is the page.** It fills the window. The bar, the key, the zoom controls and the selected protein's panel float over it. The title, the introduction and the notes column are gone. Their content is behind the "i" in the bar ("About this map"), and one line beside the scale cue says what a dot is and what distance means.

**Panels stay within a fifth of the window** (`map-layout.ts`, `arrange-panels.ts`). Short of room, a panel gives up the locator map, then the backbone, then the function sentence. After that it scrolls and shows whole rows only. The way to the protein's page stays in sight. The key opens by itself only when it fits the fifth, and is one line otherwise. That line names the roles brought out and clears them.

**The map answers the hand.** The ring and the cursor show what a click takes. Escape, an empty click and the close control let go of a protein, and a drag does not. Pointing at a role brings it out for as long as you point; choosing it filters.

**A selected protein stands out.** The others drop to half strength, and those of its ten closest that are in view are ringed and named in columns with leader lines. A role filter goes further, to a fifth. No name covers another, the selected protein or a panel.

**The panel talks biology.** In order: gene, name and role; the curated sentence; the backbone; the ten closest, marked as predicted; one button to the page. Under the ten, a line counted from the release says how many are among the protein's nearest dots, and names them. Sources are behind "Where this comes from".

**The address carries the view** as `?focus=`, `?role=` and `?region=`. A region carries a mark of its layout, so a link from another layout is refused in words rather than shown in the wrong place. Back and Forward step through selections and filters.

**The bar finds** proteins, regions and roles, and runs "Show every protein" and "Show every role". "/" and Cmd+K or Ctrl+K open it.

### Shared pieces changed

- Engine: `setCompany` and `restStrength` (rings up to ten rows and quiets the rest); `showsAll`; `setInsets` takes move options, so the map refits in motion; the whole map's margin is `min(48, 4.5% of the shorter side)` instead of 48 px; picking takes a list of raised dots, because the ten are drawn larger; `onZoomInstead` tells the page that a press was the second of two.
- Protocol: `clear-focus`, `filter-roles`, `highlight-role` and the region command, each validated against the release.
- The floating panel and the phone sheet: a `heading`, an `onClose` and a `data-cover` mark that the layout measures. The sheet peeks at 80 px instead of 92, and up to 98 px on tall phones, where two lines of name fit inside the 80%.
- The frame: a slot for tools beside the theme button. On the map the bar floats.

The protein page's files and stylesheet, and `forge/`, are as they were.

## The lead's findings after HALFWAY

| # | Outcome |
|---|---|
| 1 | Fixed. The line counts this protein's own: for p53, "2 of these 10 are among its 10 nearest dots on the map: NFATC2 and RELA." Tested on both editions. |
| 2 | Fixed. The folded key names the role and clears it. On a phone, a note over the map does while the sheet is open. Tested. |
| 3 | Fixed: "Each dot is a human protein." |
| 4 | Fixed, with a change in the engine (above). Tested; its frame time is under 10. |
| 5, 6 | Fixed. A test checks UBAP2L, ZNF267, ZNF570, SOD3, CLCC1, CACUL1 and TP53 at both sizes on the full edition. By hand, 60 proteins at both sizes showed no overlap. |
| 7 | Fixed. The keyboard's card stands clear of its marker, and the card keeps off the callouts. |
| 8 | Decided: a double click only zooms, and takes back what its first press chose. Tested. Forward may still hold that step. |
| 9 | Won back: p53 shows the locator map at 1440 × 900. |
| 10 | Fixed and tested, with an exception to the fifth (below). |
| 11 | Fixed and tested at 1280 × 620 and 721 × 900. |
| 12 | Fixed in part. A name slides sideways to stay on the screen while its own place stays under it, so the largest group (541 proteins) is named. The Krueppel zinc-finger family (383) is not: its name would have to slide off its own place. The G protein-coupled receptors (274) are not either: slid inward, their name runs into "EGF-like domain", a larger group's. Shorter names on a phone would solve both. |
| 13 | Fixed: the list is 351 px wide, as the bar is. |
| 14 | Fixed: with the groups open, nothing in the sheet is wider than it. |
| 15 | Fixed where the height allows two lines within the 80%. ITPR3 and PTPRB are whole at 375 × 812, and still cut in the peek at 360 × 640. |
| 16, 17 | Fixed: the walkthrough has the panels' close control, and a key. |
| 18 | As it was: on a phone the walkthrough leaves the map 48.6% of the screen. The 80% cases do not include it. |

## The lead's four points on `ae80b00`

Each has a test that was seen to fail on `ae80b00`.

| Point | What was done |
|---|---|
| "kinase" hid the region it found | A region or role that has the typed word as a whole word in its name now comes first, and Enter takes it. When only the start of a word matches, or a protein goes by exactly what was typed, the best protein stays first and the places follow it at once, above "More proteins". Tried on the full edition at 1440 × 900 and 375 × 812 with "kinase", "finger", "transporter", "matrix" and "olf": the first region or role is in sight each time |
| The closest lost their names where outlines are drawn | The line to a name now ends around the protein's own outline, and names keep off every outline. A line crosses another protein's outline only for a name that has no other way. After "Compare shapes", RELA, ERBB4, ERBB2, INSRR and MCPH1 have their names |
| "Zoom in" pushed the chosen protein away | The map no longer leaves room for a key that is about to fold, so p53 stands in the middle of the open map from the start (x 560 at 1440 × 900; it was 704). The buttons, "+" and "-" zoom about the chosen protein while it is in view. After five presses it is still at 560 |
| The ten closest were cut without a word | Beside the heading the panel says how many are below its edge: "2 more ↓" for p53 and "6 more ↓" for BRCA1 at 768 × 1024 and 1024 × 768. It counts down as the reader scrolls. The rows shown are as many as before |

## Where this departs from decision 18, or adds to it

- **A window 480 px high or less breaks the fifth.** There a panel within the fifth showed 25 px of its content, so it may take the height there is.
- **Zoom steps are 1.6 times**, and a double click 2 times as before.
- **The two greys are drawn at half strength** until the reader asks for them.
- **The panel lets presses through for its first half second,** so that the second press of a double click near the right edge reaches the map.
- **Without a map** (no WebGL 2) the key and the scale cue are not shown, because nothing is in view to count.
- **Choosing a region in the bar adds no Back step,** because it is a move of the map.

## Done when

### 1. `check:all` and `e2e:full`

```text
$ COREPACK_ENABLE_DOWNLOAD_PROMPT=0 GC_DEV_PORT=5190 GC_PREVIEW_PORT=4190 corepack pnpm check:all
(lint)    Checked 291 files in 134ms. No fixes applied. Found 4 infos.
(format)  Checked 291 files in 56ms. No fixes applied.
(test)    packages/protocol 121 passed, packages/ui 40, packages/engine 105, packages/query 200, apps/web 252
(budget)  First-load JavaScript: 142.6 KB gzip, within the 150.0 KB budget.
(mypy)    Success: no issues found in 106 source files
(pytest)  334 passed in 120.54s
(e2e)     217 passed (7.7m)
exit 0
```

It ran on `bd66207`, with one-minute loads of 22.8 at the start and 46.8 at the end, and 34% of memory free at the start.

**It took three runs to get there.** The app's code was the same in all three:

| Run | Browser tests | What failed |
|---|---|---|
| 1, on `fed1e4c` | 216 passed, 1 failed | The link round trip. The app was right and the test too early: a drag that is drawn slowly pauses on its way, and the address first names that place, then within 0.3 s the last one. The test copied the first. Fixed in `bd66207`: it waits until the address matches the map. It passed 8 of 8; before that, 1 of 9 while I looked for the cause |
| 2, on `bd66207` | 216 passed, 1 failed | `map-engine.spec.ts`, "an arrow key moves through the frames in between": 2 frames seen, 3 needed. This is the count of frames that the ledger already keeps for `steady-browser-tests`, so **I did not change it**. It and its three siblings then passed 16 of 16 at a load of 43 |
| 3, on `bd66207` | 217 passed | nothing |

The full edition, on `fed1e4c`. After it only the link test changed, in the sample's suite, which this one does not run:

```text
$ VITE_RELEASE_BASE_URL=/release/atlas-full/ corepack pnpm --filter @genomecanvas/web run build
$ corepack pnpm --filter @genomecanvas/web run e2e:full
72 passed (6.3m)
exit 0
```

One-minute loads were 25.0 at the start and 31.9 at the end, with 25% of memory free at the start.

**`corepack pnpm e2e:full` as one command has not run on the final code.** It last passed whole on an earlier commit of this branch, with the 57 tests there were then. This time I left out its first step, `release:local:full`, as you asked. It starts wrangler once for each of 94 files, about 40 s each on this Mac, and was ended twice before any test began. The local store was already complete: all 94 files matched by sha256.

No browser test was removed. These were changed:

| Test file | What changed, and what covers the old behaviour |
|---|---|
| `helpers.ts`, `altered-release.ts` | `openAbout`; up to 60 s for the first drawn frame; the altered release now has a closest list of its own, served by range |
| `atlas.spec.ts` | A region's name may stand up to 20 px above its protein, equally for all. The audit opens About. The canvas is measured as the whole window |
| `commands.spec.ts` | The panel's heading is level 2. The UniProt link is read after opening "Where this comes from". The titin test zooms in first and then checks that the camera stays |
| `figures.spec.ts` | The notes are read inside About. New: the closest names and similarities, and "this sample's own 64 proteins" |
| `frame.spec.ts` | One more tab stop, for About. A theme press keeps the same canvas and recolours the dots; before, it built a new one |
| `loading.spec.ts` | Without a drawing there is no key and no scale cue |
| `map-shapes.spec.ts` | The backbones file is never fetched whole (before: not at all, but the panel now reads its protein's range). Picking an outline is read from the map's own state. Stale outlines are checked at rest |
| `phone-map-fit.ts` | Every protein stands clear of every control and fills at least 70% of the free room (before: a share of the height) |
| `reader.spec.ts` | Notes inside About. The phone test goes peek, half, closed, and opens About by keyboard |
| `search.spec.ts` | The list's name and the heading's level |
| `trail.spec.ts` | The heading's level, and the "+" key where the phone's walkthrough has no zoom button. "An immediate map focus" now requires that only two zooms are ever drawn (before: two frames), because the map may first make room for the sheet. It fails when the map is allowed to fly |
| `map-engine.spec.ts` | The tests of moves run in an 800 × 600 window. Drawn in software, the larger map left a 200 ms move with too few frames to see |
| `map-screen.spec.ts`, `e2e-full/map-screen.spec.ts` | New files of this step. For the lead's four points they gained five tests and three |
| `e2e-full/full.spec.ts` | The list's name, the count in the "Proteins" group, the groups inside About, and titin's link keeping every placed protein in view |

### 2. The map's share of the screen

From `e2e-full/map-screen.spec.ts`, which samples the window every 5 px and asks what a pointer would touch; `e2e/map-screen.spec.ts` checks the same ten cases on the sample.

| Screen | Nothing, before | Nothing, now | p53, before | p53, now |
|---|---|---|---|---|
| 360 × 640 | 56.6% | 80.8% | 18.7% | 80.1% |
| 375 × 812 | 68.2% | 85.7% | 27.8% | 84.2% |
| 768 × 1024 | 47.9% | 93.9% | 47.3% | 81.2% |
| 1440 × 900 | 58.6% | 85.8% | 58.2% | 80.3% |
| 2560 × 1440 | 70.2% | 95.0% | 70.1% | 89.4% |

Names, callouts and the scale cue stand on the map and let the pointer through, so they count as map.

### 3. Pictures

48 pictures, with a table of what each shows and which have a "before": [`README`](../visuals/map-screen/README.md). I looked at every state in both themes.

### 4 to 9. Behaviour

All in `e2e/map-screen.spec.ts` unless named:

| # | Test | What it requires |
|---|---|---|
| 4 | "a link carries the protein, the roles and the part of the map to another screen" | The address names the place where the map rests. A link made at 1440 × 900 after a drag opens at 375 × 812 and 2560 × 1440 with p53 named on the map, only receptors at full strength, the same middle within 2%, and at least as much around it |
| 5 | "one can work by keyboard alone: choose, filter, let go, open the protein's page" | No pointer is used |
| 6 | "letting go of a protein" | Escape, an empty click and the close control each do it. A drag that ends on an empty place does not |
| 7 | "over the whole map, a click on a drawn protein's centre chooses that protein" | On the sample, at least 15 proteins, each chosen from its drawn centre. On the full edition (`e2e-full`), 40 of 40 clicks took the ringed protein; 16 of those 40 were the protein aimed at, because the centres of the rest lie under another dot |
| 8 | `figures.spec.ts`: "the counts on the page are the release's" and "a protein's closest and their similarities are the release's, and so is what they were chosen from" | A test release with changed counts, 64 proteins and its own closest list; all of it appears on screen |
| 9 | The audits at the end of "the bar", four runs: two sizes, two themes | No axe violation with p53 selected, with the bar open, and with places and proteins found |

### 10. Budgets

Search and frame time were measured before the lead's four points were done, and not again after them. The first-load JavaScript is from the final code.

"Before" is `13cdcc5`, served from a copy beside this one. Load is the one-minute average.

**First-load JavaScript:** 123.3 KB before, 142.6 KB now, of 150 KB (gzip, from `check:all`).

**Search,** full edition, 77 queries, three interleaved rounds of `measure-search.ts`, limit 30 ms at the 95th percentile:

| | median | 95th percentile | load |
|---|---|---|---|
| before | 2.2, 2.3, 2.1 ms | 5.4, 6.0, 5.4 ms | 20, 18, 21 |
| now | 2.2, 3.4, 2.1 ms | 5.4, 16.4, 5.2 ms | 19, 18, 19 |

The script times the protein search, which this step did not change. It does not time the new search for regions and roles.

**Frame time,** real GPU (Metal), full edition, 1440 × 900 at ratio 2, 600 frames, three interleaved rounds at loads of 14 to 28:

| View | Build | Drawing buffer | Interval, median | Render median | Render p99 |
|---|---|---|---|---|---|
| Whole map | before | 2217 × 1380 | 16.7 ms | 3.6, 3.3, 3.0 ms | 4.7, 4.7, 4.1 ms |
| Whole map | now | 2880 × 1800 | 16.7 ms | 4.0, 4.3, 3.9 ms | 5.7, 7.1, 5.9 ms |
| p53 selected | before | 2217 × 1380 | 16.7 ms | 3.5, 3.1, 3.8 ms | 5.6, 4.9, 5.1 ms |
| p53 selected | now | 2880 × 1800 | 16.7 ms | 4.0, 4.4, 4.5 ms | 6.2, 6.0, 7.3 ms |

Drawing the whole map takes about 0.9 ms longer at the median. That comes from the larger map, which has 1.7 times the pixels, and not from the new code. At the old map's size (a 1109 × 690 window, buffer 2218 × 1380) three more rounds gave 3.7, 3.7 and 3.5 ms now, against 3.8, 3.5 and 3.7 ms before. **Strictly, then, the render time did regress** against the engine step's report (2.6 and 3.5 ms at ratio 2), because this step asks the map to fill the window. No frame is missed for it: the interval stays at 16.7 ms.

**While the map moves** (`measure-map-shapes.mjs`, 360 frames, two rounds, loads of 22 to 30): the interval is 16.7 ms at the median and 16.8 ms at p99 in every run, before and now. The render medians are 1.7 to 1.9 ms before and 2.1 to 3.0 ms now.

**Late frames.** With p53 selected, a run shows 5 to 7 late frames of 600, against 2 to 5 before. All but one of them now fall in the first 62 frames, while the panel's function, closest list and backbone arrive. A reader's own drag of 240 steps had 1 or 2 late frames before and 0 or 1 now. It costs 1.5 to 2.0 ms of script a frame, against 0.3 to 0.4 ms before: the counts in the key and the names are worked out again for every frame.

### 11. Mutations

Fourteen, made before the lead's four points, each applied alone, built, tested and restored by a script. Each made a browser test fail:

| # | The app is broken so that | What the test printed |
|---|---|---|
| 1 | panels may cover 30% | expected ≥ 0.8, received 0.789 |
| 2 | Escape does not let go | the panel: expected 0, received 1 |
| 3 | an empty click does not let go | the panel: expected 0, received 1 |
| 4 | a double click keeps its first choice | the panel: expected 0, received 1 |
| 5 | the panel takes the second press | the panel: expected 0, received 1 |
| 6 | a click picks 20 px beside the pointer | expected `A0A024RBG1`, received `P36969` |
| 7 | a link's region is ignored | expected < 0.81, received 1.62 |
| 8 | names do not know where the selected protein's name stands | on Q5T1Q4: expected no overlap, received one |
| 9 | the similarities are typed into the app | expected "0.93", received "similarity 0.67" |
| 10 | the sample's size is typed into the app | expected "this sample's own 64 proteins" |
| 11 | the other dots stay at full strength | expected 0.5, received 1 |
| 12 | the bar finds no regions or roles | expected "Actin-binding", element not found |
| 13 | the key always counts the whole map | expected < 12, received 12 |
| 14 | the walkthrough covers the failure notice | "Reload page" could not be pressed |

The first run found a hole: number 4 passed. Its test now waits longer, and a second test was added (`Catch a double click that keeps its first choice`). Numbers 4, 6, 8, 11, 12 and 14 were run again, 8, 11 and 12 because in the first run the first frame never came in time (for 12 the break itself was badly chosen, and was replaced), and 6 because 6 px beside the pointer still finds the same protein.

**The lead's four points.** Their tests were run against the app's code as it was at `ae80b00`, and then against the code as it is now:

| Point | On `ae80b00` | Now |
|---|---|---|
| The bar, at both sizes | expected "Region of", received "ATM … Serine-protein kinase ATM" | 2 of 2 pass |
| Names beside outlines (full edition) | missing: RELA; ERBB4, ERBB2, INSRR; MCPH1 | 6 of 6 pass |
| Zoom by the button, and by "+" | expected < 2 px from the middle, received 944 and 352 | 2 of 2 pass |
| How many are below the edge | the note: element not found | passes |

The unit tests for `callouts.ts`, `find-places.ts` and the engine's keys also failed on that code, and pass now. In the first run on the new code the BRCA1 test failed once: the outline had not been drawn after 20 s. In software at a load near 60 it took 30 s in a trial, and with the real GPU 2 s, with the right names both times. The test now waits up to 60 s for it. The six passes are from after that change, at loads of 55 to 100.

### 12. Commits and tree

Twenty-six commits. `git status --short` prints nothing after this report's commit.

**Four commits are not small.** "Make the map the page" (1,894 lines added) replaced the screen in one go, because its parts do not work without one another. "Carry the view in the address and keep names clear" (1,053) and "Find regions, roles and actions in the same bar" (566) each hold more than one concern. "Test the map screen as a reader uses it" (1,087) is tests only. I did not rewrite them, as the work order asks.

**Three commits do not stand alone.** In `c15bcba`, `4f6d2fa` and `d07ada4` I split one file by hunks, and a block of `e2e/map-screen.spec.ts` landed inside another test. `d11e7c4` puts it right. The app's own code was not checked commit by commit, so bisect to `ae80b00` or `d11e7c4`, not between them.

## The ledger's follow-ups for this step

Done: a command that drops a focus; role dimming and region fitting wired up; the protein's name shown once under the pointer; the hover card keeping off names where there is room; the groups table's headers; no bar over a name on a phone; names measured in the face they are drawn in; a theme press that keeps the view; the search's hint uncut at 375 px; the bar over the map.

Not done, as ideas for later: the vocabulary's own term on hover, and shorter names on a phone. "Keratin" is no longer among the names in the first view at either size, so I did not look at its place again.

## What was learned

- **A test can look too early and pass.** The double-click test passed with the fix taken out, because it looked before the first press had been carried out. Only the mutation showed it. The test now waits for the map to rest, and a second one holds the page's clock between two slow presses.
- **What opens under the pointer takes the next press.** The panel took the second press of a double click near the right edge. It showed only at that edge, and only by hand.
- **A share of the screen has to be measured, not added up.** Rounded corners, shadows and gaps between controls moved it by one or two points, which is the whole margin at 1440 × 900.
- **A map that fills the window is slower to draw in software,** so tests that lean on time got weaker without a word of them changing. Four runs of the suites, at loads of 20 to 100, each failed on one or two different tests; every one was a wait or a count of frames. All but the one count in `map-engine.spec.ts` are now steadier (see the changed tests).
- **On a busy computer a mutation can fail for the wrong reason.** At a load near 48, four mutations "failed" because the first frame came late. I ran those again rather than count them.
- **Test data has to be served as the real host serves it.** The altered release answered a range request with the whole file, and the app rightly refused it.

## Notes for the lead

- **Load.** The Mac was at 20 to 160 for most of the last hours. If a suite fails for you, look first at the load and at whether the failure is a wait.
- **`steady-browser-tests`** comes next. `map-engine.spec.ts` still counts frames in the middle of moves ("moves through the frames in between"), and it failed one of my last three runs. I gave it a smaller window and left the rest to that step.
- **The key's counts are worked out again for every frame of a move:** about 1.5 to 2 ms of script on this Mac. It costs no frames here, nor on a phone-sized screen with the processor slowed six times. If a slow phone ever shows it, count only when the map comes to rest.
- **Shorter names on a phone** (finding 12) and **the vocabulary's own term on hover** are the two ideas left. The first needs words from the release, so it starts in the Forge.
- My dev server is still running on port 5190.
