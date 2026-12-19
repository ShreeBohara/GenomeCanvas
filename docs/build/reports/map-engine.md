STATUS: PARTIAL
8 of 9 exit criteria passed in full. The ninth passed in part: the tree is clean, but one of the 15 commits is large. Section D was cut, as the work order's cut order allows. Its measurements are below and favour drawing with WebGL 2 directly, but that engine is not built.

Branch `worker/map-engine`, cut from `v2` at `c638f48`. Section A ends at `72ec328` ("A done: test every mechanism of section A in the browser"). Commits: `c638f48..1b2e943` (15 commits), then this report's commit, whose hash is in my reply. Nothing was pushed.

## What changed

The engine draws on demand. Its frame loop (`frame-loop.ts`) asks for an animation frame only when something asks for one, and only while there is more to do. It tells its host three things: what is drawn moved (`onView`), the protein under the pointer changed (`onHover`), and the first frame with points was painted (`onPainted`). The per-frame callback is gone, and so are the eight `data-` attributes the page wrote in every frame. The page exposes `canvas.mapState()` once. Every test and measuring script reads the map's state through it when it needs it.

Every programmatic move flies from the current camera: focus, compare shapes, show every protein, the zoom buttons, the keyboard, a double click or tap, and a region. A zoom turns about its fixed point. A short pan at one zoom slides straight, and a long journey follows van Wijk and Nuij's path. In the frame that arrives, the flight returns the target object itself. Reduced motion jumps instead. Programmatic moves take 360 ms and keyboard steps 200 ms.

The pointer: `pickDrawnPoint` chooses the dot the reader sees under the pointer. The highlighted protein's larger disc comes first, then the disc drawn on top. Full strength wins over faint, and a later instance over an earlier one. Only beside every disc does the nearest visible dot within reach count. Hover uses the same rule. The engine draws the hovered protein as a 9-pixel disc ringed in the highlight colour, in front of every other dot. The page sets a `pointer` cursor over a protein, and `grab` or `grabbing` elsewhere. A double click or double tap zooms twice as close about the first press, from the camera of that press. When the map handles a touch tap, it cancels the click the browser sends afterwards (see "A bug this step introduced and fixed").

Roles: `setRoleFilter({ roles, others: "dim" | "hide" }, move)` sets one strength per role in a uniform array. Dimmed roles are drawn at a fifth of full strength. Nothing in the buffers is rebuilt, and the change fades over 200 ms when motion is allowed. A hidden dot or shape is moved outside the clip volume and cannot be picked. A highlighted protein, and the one under the pointer, are always drawn in full. An unknown role is refused.

Regions: `showRegion({ x, y, width, height }, move)` fits a region, given in map units, into the part of the screen the panels leave uncovered. `region()` reports the region in view, and a region with no extent is refused. Both are engine APIs. Wiring them to the legend and to region names belongs to the map screen step.

Recovery and pixels: when the WebGL context is lost, the loop stops. When it is restored, three.js has already rebuilt its GPU objects from the arrays it keeps, and the engine draws them again at the same camera. The drawing buffer uses at most two device pixels per CSS pixel (`MAX_PIXEL_RATIO`, which the host can override through `maxPixelRatio`). The page still passes the full `devicePixelRatio`.

Spatial index: `point-index.ts` is a uniform grid built by counting sort. `visibleTraceRows` asks it for the rows near the view, and `comparisonZoom` asks it for the nearest points by Chebyshev distance. Unit tests compare both with the old scans over every point. The pick index is built on the first pick, not before the first frame (see "Engine size and load", under 8).

## Review notes, confirmed or overturned

- No handler for `webglcontextlost` or `webglcontextrestored`: confirmed. three.js's own handlers kept the context restorable, but nothing drew afterwards. On the full edition, the old map showed 11,730 coloured pixels before a forced loss and 0 after the restore. The new map shows 11,730 both times.
- The app passes the full `devicePixelRatio`: confirmed. The engine now caps it.
- `onFrame` writes eight attributes and re-places every group label on every frame: confirmed for every frame that was drawn. Overturned in part: the old engine already did nothing while idle. Over five idle seconds on the full edition, the old page asked for no animation frame (an init script counted 8 calls before the five seconds and 8 after). The cost lay in frames that were drawn, a pan's for example. The callback is now `onView`, called only when the view has changed.
- No double-click zoom, and the cursor never changes: confirmed, and fixed.
- `compareRow` sets the camera with no motion: confirmed, and fixed.
- A click takes the nearest protein within 15 px, so the reader often gets a neighbour: confirmed. See the pick measurement under 5.
- `visibleTraceRows` builds a string-keyed map over every point on every call: confirmed. It now keys only the rows the grid returns for the view and its margin.
- `comparisonZoom` scans every placed point: confirmed. It now uses the grid.

## Done when

### 1. `corepack pnpm check:all` with the ports set

```text
$ COREPACK_ENABLE_DOWNLOAD_PROMPT=0 GC_DEV_PORT=5182 GC_PREVIEW_PORT=4182 corepack pnpm check:all
(lint)    Checked 220 files in 67ms. No fixes applied.
(format)  Checked 220 files in 30ms. No fixes applied.
(test)    packages/engine test:       Tests  104 passed (104)
          apps/web test:       Tests  154 passed (154)
(budget)  First-load JavaScript: 116.9 KB gzip, within the 150.0 KB budget.
(mypy)    Success: no issues found in 92 source files
(pytest)  257 passed in 37.70s
(e2e, last lines)
  ✓  142 [chromium] › e2e/trail.spec.ts:432:1 › passes a light-theme desktop accessibility audit with step evidence open (446ms)

  142 passed (1.8m)
exit 0
```

It ran on `1b2e943`, with one-minute loads of 5.6 at the start and 7.2 at the end.

### 2. Context loss and restoration in a browser test

The test is in `apps/web/e2e/map-engine.spec.ts`: "draws the same proteins at the same places after the GPU is taken away and given back, without reloading". It loses and restores the context through `WEBGL_lose_context` and waits for a new frame. It then requires:

- the same camera;
- `instances` equal to the release's `placedCount`;
- a live context;
- a canvas screenshot identical to the one taken before, pixel for pixel, with more than `placedCount × 10` saturated pixels;
- a window marker, set before the loss, still present, so the page did not reload.

```text
  ✓   51 [chromium] › e2e/map-engine.spec.ts:329:1 › draws the same proteins at the same places after the GPU is taken away and given back, without reloading (1.4s)
  142 passed (1.8m)
```

### 3. Frame time before and after

Method: `git archive f5867eb` was exported beside the worktree and installed offline. f5867eb is the last commit before the engine changed, and it already carries the measuring scripts. Each tree served the full edition in turn on port 5182, and the trees were alternated twice. The command was `node scripts/measure.mjs 0 600 http://localhost:5182/ <ratio>`, run from `apps/web`. It drives Chromium through ANGLE's Metal backend on this machine's GPU (the renderer string names an Apple M3 Pro) at 1440 × 900 and times 600 frames of the whole map. Render time waits for the GPU (one pixel is read back after each frame). The "slowest 1%" column is the frame rate over the slowest 1% of frame intervals. Load is the one-minute load average.

| ratio | build | drawing buffer | frame median | slowest 1% | render median / p99 / max | load |
|---|---|---|---|---|---|---|
| 1 | before | 1108 × 656 | 16.7 ms | 32.6 fps | 2.30 / 3.90 / 8.2 ms | 9.87 |
| 1 | after | 1108 × 656 | 16.7 ms | 51.2 fps | 2.30 / 3.80 / 19.7 ms | 13.07 |
| 1 | before | 1108 × 656 | 16.7 ms | 35.9 fps | 2.20 / 3.60 / 6.4 ms | 9.81 |
| 1 | after | 1108 × 656 | 16.7 ms | 39.8 fps | 2.30 / 2.70 / 34.6 ms | 7.69 |
| 2 | before | 2217 × 1312 | 16.7 ms | 44.8 fps | 3.50 / 6.40 / 26.7 ms | 9.18 |
| 2 | after | 2217 × 1312 | 16.7 ms | 51.2 fps | 2.60 / 4.00 / 19.8 ms | 12.74 |
| 2 | before | 2217 × 1312 | 16.7 ms | 39.8 fps | 2.80 / 4.90 / 22.1 ms | 9.07 |
| 2 | after | 2217 × 1312 | 16.7 ms | 59.5 fps | 3.50 / 6.50 / 18.3 ms | 7.19 |
| 3 | before | 3326 × 1969 | 16.7 ms | 29.9 fps | 3.80 / 6.00 / 35.6 ms | 6.18 |
| 3 | after | **2217 × 1312** | 16.7 ms | 51.2 fps | 2.80 / 4.00 / 20.7 ms | 6.51 |

No regression. The render medians of the two builds overlap. Within one build, they moved by up to 0.9 ms between runs at ratio 2, and the p99 by up to 2.5 ms. Single frames of 18 to 36 ms appeared in both builds. The median frame interval was 16.7 ms in every run. Other agents' builds kept the one-minute load between 6 and 13.

The "before" static frames include the old per-frame host callback. The new engine calls the host only when the view changes, and in a static measurement it does not change. At ratio 3, the cap gives the drawing buffer 44% of the pixels.

Moving path: each tree ran its own `node scripts/measure-map-shapes.mjs http://localhost:5182/ 360`, interleaved twice. That script uses installed Chrome at ratio 1 with reduced motion. Every frame moves the camera and tells the host. There are three scenarios: dots around p53 at the focus zoom, then dots, then outlines, both at the comparison zoom.

| scenario | before: render median / p99 / max | after: render median / p99 / max |
|---|---|---|
| points | 1.80 / 3.60 / 4.7, 1.80 / 4.00 / 6.4 ms | 1.90 / 5.10 / 5.5, 1.80 / 4.60 / 5.7 ms |
| nearby points | 1.80 / 3.60 / 4.6, 1.70 / 3.80 / 4.6 ms | 1.80 / 4.50 / 4.9, 1.70 / 4.00 / 4.7 ms |
| shapes (315 segments, 2 draws) | 1.80 / 3.50 / 4.8, 2.05 / 4.20 / 6.2 ms | 1.80 / 4.10 / 4.7, 1.80 / 3.20 / 4.8 ms |

Frame intervals were 16.7 ms at the median and 16.8 ms at p99 in every run, so no frame was dropped. The medians are equal. The p99 of the points scenario was higher after in both rounds, by 1.5 and 0.6 ms, at one-minute loads of 6.4 to 8.3. The other scenarios' p99 moved by −1.0 to +0.9 ms. The lead may want to watch the points p99 when re-measuring.

The first comparison of the moving path was invalid, and it uncovered a bug in this step. Commit `85104c3` fixed it (see "What was learned").

### 4. An idle map does no work

The test is in `apps/web/e2e/map-engine.spec.ts`: "an idle map does no work: after loading, after a move, after a resize, and after the GPU comes back". An init script counts `requestAnimationFrame` calls in the page. In each of the four cases, the test waits for the map to settle, then reads the engine's counters and that count across five seconds. Every case must give `{ drawn: 0, ticks: 0, hostCalls: 0, animationFrames: 0 }`.

```text
  ✓   55 [chromium] › e2e/map-engine.spec.ts:420:1 › an idle map does no work: after loading, after a move, after a resize, and after the GPU comes back (22.7s)
```

### 5. Pick accuracy

The command was `corepack pnpm exec tsx --conditions=source scripts/measure-picking.ts http://localhost:5182/ 200 desktop|phone`, on the full edition at whole-map zoom. It samples 200 dots with a fixed seed and presses the centre of each with real input. A dot is "hidden" when a later dot's disc covers its centre, so that there the reader sees the covering dot.

| device | dot radius | centre visible: chose that dot | centre hidden: chose that dot |
|---|---|---|---|
| desktop 1×, mouse, before | 1.12 px | 58 of 98 (59.2%) | 40 of 102 (39.2%) |
| desktop 1×, mouse, after | 1.12 px | **98 of 98 (100%)** | 0 of 102 (every press chose the covering dot) |
| phone 3×, touch, before | 0.85 px | 50 of 78 (64.1%) | 34 of 122 (27.9%) |
| phone 3×, touch, after | 0.85 px | **77 of 78 (98.7%)** | 0 of 122 (every tap chose the covering dot) |

On the phone, one tap on a visible centre chose another dot. The script does not record which.

Two browser tests check the rule on the sample edition. One hovers the 16 dots with the closest neighbours, skipping any that a panel covers. For at least 8 of them it requires that a protein is hovered, the cursor is `pointer`, the pixels around the pointer change, and a click chooses the hovered protein. The other clicks the centre of the loneliest dot.

### 6. Tests for each mechanism of section A

Engine unit tests, run with `corepack pnpm --filter @genomecanvas/engine test` (14 files, 104 tests):

- **Motion** (`motion.test.ts`): a flight starts where the camera is and ends exactly at its target. It shows the target object itself in the frame that arrives, whether frames come every 16.7, 33.3 or 47 ms. It passes through the frames in between, and it counts its time from its first frame.
- **Camera paths and regions** (`camera.test.ts`): a path starts and ends exactly on its cameras. A zoom keeps its point still. A short pan at one zoom slides straight, and a long pan zooms out smoothly. A region is shown whole and centred on a laptop and on a phone. The region reported for a camera round-trips, and a region too small for the closest zoom is shown larger, never smaller.
- **Frame loop** (`frame-loop.test.ts`): no frame until asked; one frame for any number of requests; no more frames once a frame has nothing to do.
- **Roles** (`roles.test.ts`): strengths for dim and hide, an unknown role refused, and a blend that ends exactly on its target.
- **Picking** (`picking.test.ts`): the dot drawn on top wins over the nearest centre. A dot in full wins over a faint one, and a hidden dot is never chosen. The highlighted dot's larger disc wins over every other. A protein drawn as a shape has no disc. Beside every dot, the nearest one within reach is chosen.
- **Controls** (`controls.test.ts`):
  - the wheel's direction;
  - a click chooses the protein the engine names under it;
  - a handled tap cancels the browser's following click;
  - a press that moves drags the map;
  - a double click zooms from where the map was;
  - two clicks far apart in time or place are two choices;
  - a finger reaches further than a mouse for a second tap;
  - keys move in animated steps, and jump under reduced motion;
  - hover follows a mouse and not a finger;
  - detaching removes every listener.

Browser tests in `apps/web/e2e/map-engine.spec.ts` (22 tests, all among the 142 that pass):

- **Programmatic moves**: the zoom buttons, the plus key and an arrow key each record exactly two cameras under reduced motion: where the map was and where it went. With motion they record at least three, and the last equals the jump's exactly. Showing every protein returns through at least three cameras to the very same fitted view. Comparing shapes from the focused p53 records two cameras under reduced motion and at least three with motion, with the same first and last cameras.
- **The hand**: a double click on an empty place zooms exactly twice as close and chooses no protein. The place under the pointer stays still to six decimal places. A wheel turn of −240 zooms in about the pointer, which stays still to three decimal places, and +480 zooms out. The hover test and the lone-dot click are described under 5.
- **Phone**: at a device ratio of 3, the drawing buffer is exactly twice the CSS size. A tap that chooses a protein records no click on the page in the next 300 ms. A double tap zooms exactly twice as close about the first tap.
- **The engine on its own** (the built engine chunk imported into a bare page): dim and hide are checked by the colour at each dot and by whether the dot can be chosen; a highlighted dot is drawn in full whatever its role. A fade passes through intermediate strengths and ends exactly on those asked for, and an unknown role is refused. A region is shown whole and reported back, both on a laptop with a panel and on a phone with a sheet. An animated move to a region ends exactly where the jump does, and a region with no extent is refused.

### 7. Mutations, each seen to fail and then restored

Each change was made to committed code and the named test was run. The file was then restored with `git checkout -- <file>`, and the restore was confirmed clean every time. Before each browser run the engine was rebuilt, and the build had to succeed for the test to run. After the last mutation it was rebuilt from the restored code.

| mutation | test that failed | what it printed |
|---|---|---|
| context restoration skipped (no frame requested on `webglcontextrestored`) | browser: the same proteins after the GPU is given back | `Expected: > 1`, `Received: 1` (no new frame) |
| pixel-ratio cap removed (`capped = pixelRatio`) | browser: two device pixels per CSS pixel | `Expected: 2`, `Received: 3` |
| wheel direction reversed | unit: zooms in when the wheel turns away | `expected 0.835270211411272 to be greater than 1` |
| animation ending short (a flight declares arrival at 95% of its time, on the path's camera) | unit: two motion tests | `expected { cx: 3.2999198964988103, …(2) } to be { cx: 3.3, cy: -1.7, zoom: 61.7 }` and `expected true to be false` |
| dimmed role drawn at full strength (`alpha * vStrength` → `alpha` in the point shader) | browser: dims the proteins outside the chosen roles | `Expected: true`, `Received: false` |
| idle loop left running (the engine's tick always asks for another frame) | browser: an idle map does no work | `- Expected - 2`, `+ Received + 2` |
| idle loop left running (the frame loop schedules whatever the frame returns) | unit: two frame-loop tests | `expected 10 to be 4`, `expected 1 to be +0` |
| a later dot no longer drawn over an earlier one, in picking | unit: chooses the dot drawn on top | `expected +0 to be 1` |
| click after a tap not cancelled | browser: a tap sends no click; unit: cancels the click after a tap | `- Expected - 1`, `+ Received + 3` (one click recorded); `expected false to be true` |

### 8. Section D: the engine's size

The section was cut. These are the measurements behind the decision to recommend it as its own step.

Chunk size: the engine chunk was 543,983 bytes raw, 135,823 gzipped and 111,918 with brotli. It is now 553,802, 139,577 and 115,143: 9.8 KB more raw and 3.8 KB more gzipped. Sizes are as the budget script computes them (gzip level 9, brotli quality 11).

three.js's share: I bundled the engine's source with esbuild, minified, both with three.js and without. The engine's own code is 28,539 bytes raw and 11,722 gzipped. three.js is about 532,412 raw and 132,607 gzipped: 95% of the chunk's raw bytes and 92% of its gzipped ones.

What the first frame waits for: in the full edition, the first frame waits for two release files, `manifest.json` (10.7 KB gzipped) and `points.bin` (160.6 KB). The proteins, groups and unplaced lists are fetched after it, according to resource timing on a load from the dev server. Adding the first-load JavaScript (116.9 KB) and the engine chunk (139.6 KB), a visitor fetches about 428 KB before the map appears, and three.js is about 31% of that. At the figures `measure-engine-load.mjs` uses for Chrome's "Slow 4G" preset (150 ms round trip, 1.6 Mbit/s), three.js's bytes take about 0.66 s gzipped and 0.55 s with brotli. On a fast line they take tens of milliseconds.

Parse, compile and run cost little. The command was `node scripts/measure-engine-load.mjs http://localhost:4182/ 10`, against `vite preview`. It imports the chunk with the cache off, gives the engine 20,324 points and draws one frame. It ran on each build in turn, twice; the "after" build is `d96d2ab`, whose chunk was 553,590 bytes.

| build | import, CPU 1× | import, CPU 4× | import to first frame, 1× | 4× | load |
|---|---|---|---|---|---|
| before | 14.4, 15.9 ms | 24.4, 20.9 ms | 35.7, 36.1 ms | 90.6, 82.6 ms | 7.6–8.5 |
| after | 16.0, 16.0 ms | 21.6, 24.2 ms | 36.3, 35.7 ms | 81.3, 83.5 ms | 7.6–8.5 |

Engine size and load: an earlier version built the pick index in `setPoints`. The same comparison then showed the first frame 7 ms later at 4× (83 and 87 ms after, against 76 and 80 before). Commit `d96d2ab` builds the index on the first pick instead.

Decision: drawing with WebGL 2 directly is clearly better for a visitor on a slow connection. It saves about 130 KB of compressed bytes before the first frame, less the few KB a hand-written renderer would add. On a fast connection it changes little. It was not built here.

What it needs:

- two programs compiled from the existing GLSL 3 sources, which are already hand-written;
- two vertex array objects with instanced attributes;
- uniform upload, blending and depth state, and the drawing buffer's size;
- after `webglcontextrestored`, a rebuild of all of that from the engine's own arrays. three.js does that job now.

The browser tests written here would guard it: context loss with a pixel comparison, the idle counters, pixel checks for dim and hide, and picking. It would replace the choice in decision record 3 (three.js on WebGL 2 with instanced geometry), so it needs a decision record of its own. This step did not write one.

### 9. Commits and tree

`git status --short` is empty after this report's commit.

The engine rewrite, `cae6dc5`, is large: 1,109 lines added and 386 removed across 20 files. The host interface changed in one piece. The per-frame callback that the page, its tests and the measuring scripts all relied on went away, so they changed with it. Its body says so. The pure parts it is built from came first, each in its own commit with its tests. The other 14 commits are small.

```text
a695c26 Measure frame time at any pixel ratio, with render percentiles
f5867eb Measure pick accuracy and the engine's load cost
5973deb Index placed points in a grid for the map's shape queries
5bf1489 Pick the dot drawn on top under the pointer
c239c97 Add camera paths between views and regions of the map
85a77f8 Add flights, an on-demand frame loop and role strengths
cae6dc5 Draw the map on demand and animate every programmatic move
1ed134d Read the map's state on demand in the measuring scripts
c39c016 Test that a flight shows its target in the frame that arrives
72ec328 A done: test every mechanism of section A in the browser
a00485d Measure what each drawing-buffer pixel ratio costs and shows
d96d2ab Build the pick index when the pointer first needs it
85104c3 Count a measured frame as the map's first painted frame
394b55b Cancel the click a browser sends after a tap on the map
1b2e943 Say where the map came back when a pick measurement stops
```

## Pixel-ratio cap

The command was `corepack pnpm exec tsx --conditions=source scripts/measure-pixel-ratio.ts http://localhost:4182/ 240`, against the built app on `vite preview`. It emulates a 375 × 812 phone at ratio 3 and draws the full edition's 20,324 placed proteins on a 375 × 560 canvas, with the cap at 1, 2 and 3. For each cap it times 240 frames with the GPU synchronised, and screenshots the map at zoom 1, 6 and 24.

- Sharpness is the mean luma difference between neighbouring screen pixels, as a share of what ratio 3 shows.
- The difference is the mean absolute difference from ratio 3, in 8-bit levels over the whole canvas.

Two runs, at loads of 6.6 and 5.8:

| cap | drawing buffer | render median / p99 / max | sharpness at zoom 1 / 6 / 24 | difference at zoom 1 / 6 / 24 |
|---|---|---|---|---|
| 1 | 375 × 560 | 2.2 / 4.1 / 10.7, 2.3 / 4.7 / 10.1 ms | 0.733 / 0.843 / 0.889 | 0.69 / 0.74 / 0.23 |
| 2 | 750 × 1120 | 2.7 / 4.5 / 7.8, 2.6 / 3.0 / 7.2 ms | 0.936 / 0.959 / 0.967 | 0.27 / 0.30 / 0.07 |
| 3 | 1125 × 1680 | 3.5 / 5.3 / 9.8, 3.3 / 3.8 / 9.3 ms | 1 | 0 |

The pictures were identical in both runs. The cap is 2. It keeps 94 to 97% of ratio 3's edge contrast with 44% of its pixels, where ratio 1 loses 11 to 27%.

This GPU is not limited by fill rate at these sizes: render time rose about 30% from ratio 2 to 3, for 125% more pixels. A phone's GPU is more likely to be fill-limited, so the saving there should be larger. That was not measured, for want of a phone.

## A bug this step introduced and fixed

The engine chooses a protein when a press ends, where pointer positions are exact, instead of on the click that follows. On a touch screen, though, the browser sends that click after the page has reacted to the tap. Choosing a protein opens the reading sheet, so the click landed on whatever had moved under the finger.

The phone pick measurement stopped on its fourth tap: the tap chose a protein, and its click then followed "Follow p53 and titin". The three taps before it had sent their clicks to the sheet's handle twice and to the protein record once.

Commit `394b55b` cancels the `touchend` of a touch the map handled, so no click follows. A browser test counts the clicks a phone tap sends, and with the cancel removed it recorded one. Mouse presses were left as they were. The desktop measurement, which stops as soon as the map does not come back to the whole view, ran through all 200 presses.

## What was learned

- Moving an action from `click` to `pointerup` changes what the browser's synthetic click hits. Only a measurement with real touch input on a phone layout showed it. The existing browser tests tapped places where nothing moved.
- A development-only path that bypasses the frame loop must still report what the loop reports. Measured frames did not count as painted, so the page held back its loading after the first frame, and a focus link moved the camera only after the measurement. The moving-path comparison showed it: the "before" and "after" runs started at different cameras.
- Interleaving the two builds mattered more than repeating runs. The same chunk's import time at 1× moved from about 10 ms in an earlier run to 14 to 16 ms later in the day, as other agents' load changed. Only the interleaved runs showed the eager pick index's 7 ms.
- On this machine the browser paces frames at 16.7 ms, so the median frame interval was 16.7 ms in every run, whatever the build. GPU-synchronised render times and the slowest frames are what tell builds apart.
- A recorder of cameras has to take its first sample at once, because a reduced-motion jump lands before the next animation frame.
- tsx wraps functions declared inside code sent to `page.evaluate` in a `__name` helper that the page lacks. The pixel-ratio script defines a stub.
- `biome check` also sorts imports. It reports 13 import-order findings both at this step's base and at its end. The repository's gates run `biome lint` and `biome format`, so they never see them.

## Notes for the lead

- Behaviour to know when checking:
  - The first click of a double click on a protein chooses it. The second zooms about the first press, from the camera of that press, and so replaces the flight to the protein.
  - The zoom buttons zoom about the centre of the uncovered area, not of the canvas.
- Ideas outside this work order:
  - Build the WebGL 2 engine of section D as its own step, with a decision record.
  - Wire `setRoleFilter` to the legend, and `showRegion` to region names, in the map screen step.
  - The hover label can cover a group label (label placement).
  - Either add `biome check` to the gate or sort the imports it reports.
  - Measure the pixel-ratio cap on a phone's GPU.
- Screenshots: taken headless, in light and dark, at 1440 × 900 (ratio 2) and 375 × 812 (ratio 3), and looked at. They are not committed.
  - Hover draws the ring and the protein's label in both themes, a dark ring on light and a light ring on dark.
  - On the phone, a tap selected a protein and opened its sheet.
  - On the desktop, a double click beside a dot chose that protein with its first click and zoomed in with its second.
- Servers: every dev and preview server started for this step has been stopped. Ports 5182 and 4182 were free at the end.
