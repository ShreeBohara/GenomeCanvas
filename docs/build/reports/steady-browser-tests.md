STATUS: DONE
5 of 5 exit criteria passed.

Branch `claude/relaxed-kapitsa-2feb94`, cut from `v2` at `00ed8c1` (the session started on `main` and was moved with `git reset --hard refs/heads/v2` before any work). Six commits of tests and their settings, `12d9afb` to `7e43d35`, then this report. Nothing was pushed.

## What changed

**Short moves run on a clock the test drives** (`apps/web/e2e/move-frames.ts`, new). `momentsDuring` stops the page's clock, gives the command, then draws one 16 ms frame at a time until nothing moves, and returns every state it saw. `expectSteady` asks for at least ten states, each nearer the end than the one before, never back and never past. The recorder that sampled whatever frames the app happened to draw (`startRecordingCameras`, `recordedCameras`) is gone.

| Test | Said before | Says now |
|---|---|---|
| zoom in, zoom out, plus key, arrow key | 3 positions or more; last as a jump's | 10 or more, each further along; last as a jump's |
| show every protein | 3 or more; last as fitted | 10 or more, each further along; last as fitted |
| compare shapes | 3 or more; first and last as a jump's | 10 or more, each further along; first and last as a jump's |
| camera to a focused protein (`commands`) | 3 or more | 10 or more, each further along, ending where a jump does |
| move to a region (engine) | 3 distinct positions | 70 or more for a 1200 ms move, each further along |
| role fade (engine) | some strength between 0 and 1 | 10 or more states, each further along |
| double click | saw it moving | 10 or more, each further along |
| double tap | saw it moving | the same, with 100 ms of page time between the taps |
| idle map, its zoom | saw it moving | 10 or more, each further along |
| trail by keyboard (`trail`) | two zooms: a jump | the same, on the driven clock |

Besides the moves the order names, the double click, the double tap, the idle map's zoom and the role fade also had to catch a move in the act.

The reduced-motion halves still ask for exactly two states. The move tests had been given an 800 × 600 window; they run at the normal size again.

**The outline test waits for the held answer** (`map-shapes.spec.ts`). It let the held requests go while the view was still zooming out, and waited for them with `waitForLoadState("networkidle")`, which returns at once on a page that has been quiet before. On an app that draws late answers it passed 10 times in 10. It now answers the requests only after the zoom out has come to rest, waits until each has ended, lets 60 frames pass, and then asks for no outlines. On the same broken app it failed 10 times in 10, with 7 or 8 outlines on the map.

**One place says how long a wait may take.** `WAIT_MS` = 90 s in `playwright.config.ts`, for assertions, actions, page loads and the server's start; a test may take four such waits. The limits that `openAtlas`, the idle test and `e2e-full/` had set for themselves are gone, and no wait among them was longer than 90 s. Actions and page loads had no limit of their own and ran into the test's 120 s; they now stop at 90 s. Unit tests get 60 s in place of Vitest's 5 s (`vitest.base.ts`, read by all five packages); a throwaway test of 6 s passed in each of the five, and failed at 5 s in `protocol` before that package had a settings file.

**On GitHub a run stops after five failures** (`maxFailures`, added when the lead asked). A broken app now takes 90 s to fail each test, and the browser job is cut off at 20 minutes.

**Left as they were, on purpose.** Fixed waits that slowness cannot turn red, because what they follow has already happened: 300 ms and 500 ms before "nothing happened" checks, and 600 ms between two clicks so that they are not a double click. `test.slow()` on two long journeys.

## Done when

Every command that serves or tests had `GC_DEV_PORT=5186 GC_PREVIEW_PORT=4186`. "Load" is the Mac's one-minute load average; it has 11 cores.

### 1. `check:all` on one commit: passed

`corepack pnpm check:all` on `7e43d35` with a clean tree: exit 0, no retries. Load 21 before, 25 after, and 24 to 35 while the browser tests ran. In the same run 718 unit tests and 334 Python tests passed.

```
  ✓  217 [chromium] › e2e/trail.spec.ts:440:3 › passes a dark-theme desktop accessibility audit with step evidence open (659ms)

  217 passed (4.7m)
```

The full-edition tests are not part of `check:all`, and two of their files changed, so they were run on the same commit too: the app built for the full release, then `e2e:full`, against a copy of the main checkout's local store that was checked to hold the same bytes as this checkout's `atlas-full`. `72 passed (4.0m)`; load 13 before, 24 after.

### 2. Before and after, slowed: passed

Every page's processor was slowed 40 times with Chromium's `Emulation.setCPUThrottlingRate`, using a temporary copy of the tests and a temporary config that were never committed. 40 was chosen on trial runs of ten move and outline tests: 8 and 20 failed none of them, 40 failed two.

```
GC_BEFORE=1 GC_CPU_RATE=40 corepack pnpm --filter @genomecanvas/web exec playwright test -c playwright.slow.config.ts
  10 failed
  207 passed (49.4m)

GC_WAITS=1 GC_CPU_RATE=40 GC_SLOW_DIR=e2e-slow2 corepack pnpm --filter @genomecanvas/web exec playwright test -c playwright.slow.config.ts
  217 passed (48.0m)
```

The first ran the old tests with the old limits (20 s a wait, 120 s a test), load 23 before and 12.5 after. The second ran the new tests with the new limits, load 13 before and 51 after, from other work on the Mac.

| Test that failed before | Why it failed | After, at 40× |
|---|---|---|
| `commands`: the camera moves to a focused protein through the frames in between | saw 2 camera positions and needed 3: the move fell into one frame | passed, 23 s |
| `map-engine`: showing every protein moves back through the frames in between | the same | passed, 15 s |
| `map-engine`: a double tap zooms in twice as close | asked whether the map was moving after the move had ended | passed, 20 s |
| `map-engine`: an idle map does no work | the same, at its zoom | passed, 49 s |
| `map-screen`: the map keeps four fifths of the window, 768 × 1024, nothing chosen | one probe of what is on top at every fifth pixel gave no answer within the 20 s wait | passed, 23 s |
| the same, 768 × 1024, p53 chosen | the same | passed, 28 s |
| the same, 1440 × 900, nothing chosen | the same | passed, 25 s |
| the same, 1440 × 900, p53 chosen | the same | passed, 31 s |
| the same, 2560 × 1440, nothing chosen | the same | passed, 1.1 min |
| the same, 2560 × 1440, p53 chosen | the same | passed, 1.3 min |

The margin that is left: the longest single wait was 67 s of the 90 s allowed (that probe at 2560 × 1440), and the longest test 2.1 min of the 6 min allowed.

The third cause the order lists, the outline count read while the view still moves, turned nothing red: the map screen step had already made the test wait for the view to settle before it counts. What was left was that it could pass on a broken app (above).

### 3. Red when the app is broken: passed

Each breakage was made in the source, the web app rebuilt, the tests that should notice run (`corepack pnpm --filter @genomecanvas/web exec playwright test <spec files> -g '<their names>'`), and the source restored with `git checkout`. Normal speed.

| Breakage | Where | Last lines, and what was seen |
|---|---|---|
| a move jumps to its end | `packages/engine/src/motion.ts` | `11 failed`: 2 states where 10 (or 70) are asked for |
| a move stops at nine tenths | same | `10 failed`, `1 passed`: the camera rests somewhere other than after a jump. The one that passed is the idle map, which never said where the zoom lands |
| a move first goes the wrong way | same | `11 failed`: the first state is behind the start |
| outlines come back after the zoom out | `apps/web/src/atlas-shapes.ts` | `1 failed`: 8 outlines on the map where 0 are asked for. With `--repeat-each=10`: the old test `10 passed`, the new one `10 failed` |
| the map never draws | `packages/engine/src/atlas.ts` | `3 failed`, each at the 90 s limit, having seen no points and no frame |
| the role fade happens at once | same | `1 failed` |
| reduced motion is ignored | same | `7 failed`, all that expect a jump |
| the double-tap window shrinks to 50 ms | `packages/engine/src/controls.ts` | `1 failed` |

The limit for GitHub was checked the same way. With the map never drawing, `CI=1 corepack pnpm --filter @genomecanvas/web exec playwright test --workers=1`, the slowest case, printed `Testing stopped early after 5 maximum allowed failures.`, `5 failed`, `212 did not run`, after 7.6 min; load 22 before, 20 after.

### 4. Time of a full run: recorded

| Browser tests, sample | Result | Load |
|---|---|---|
| before, unchanged code (`corepack pnpm e2e`) | `217 passed (4.7m)` | 13 before, 22 after |
| after (inside the `check:all` above) | `217 passed (4.7m)` | 24 to 35 |

Both took 4.7 minutes, the later one under the heavier load. They are single runs, so this shows only that the change did not visibly slow the suite.

### 5. Tree, commits, nothing pushed: passed

```
$ git status --porcelain            # nothing
$ git log --format='%h %s' 00ed8c1..7e43d35
7e43d35 Stop a CI browser run after five failures
6346fd4 Leave a moment between the two taps of a double tap
8c66c23 Answer held outline requests after the zoom out has rested
65b5477 Watch short moves on a clock the test drives
bbfce69 Keep one limit for how long a browser test may wait
12d9afb Give unit tests a minute before they time out
$ git branch -r --contains 12d9afb  # nothing
```

## The same causes elsewhere

Looked through `e2e/` and `e2e-full/` for limits written into tests, waits that wait for nothing, and reads taken while the map may still move. A temporary probe logged every camera read taken during a move, over a whole run at normal speed: they were all inside polls, or (`atlas.spec.ts`, arrow key) read values that a sideways pan does not change.

| Where | What | Done |
|---|---|---|
| `search.spec.ts:33` | `waitForLoadState("networkidle")` after the page has loaded waits for nothing, so the check after it could miss a fetch the app made late. It cannot turn red on a slow computer, and nothing on the page says the app has finished asking, so any wait there would be a guess | left |
| `protein-page.ts:131` | `toBeEnabled({ timeout: 30_000 })` | left for the protein page step |

## What was learned

- **A longer wait does not help a test that has to catch something passing.** Slowed far enough, a 200 ms move is over in one frame. Stepping the page's clock takes the computer's speed out of the question.
- **The page's clock can drive the map.** `page.clock` fakes `requestAnimationFrame` and `performance.now`, which is all the engine's moves read, and the software WebGL draws as usual.
- **`waitForLoadState("networkidle")` after the page has loaded waits for nothing.** The outline test had relied on it for its held answers.
- **A green test of something late proves nothing until it has been seen to fail.** The outline test passed every time, on the right app and on a broken one.
- **A stopped clock makes two taps simultaneous.** The double-tap test now sets the gap itself.
- **Not every fixed wait is a slowness problem.** Removing the 600 ms between two clicks would have let a fast computer read them as a double click.
- **20 s was not enough for every single wait.** The probe of what is on top asks about 147,000 places on a 2560 × 1440 window in one go. Trying the slowing on the move tests alone had not found it; only the whole suite did.
- **Vitest's default is five seconds** and no package had set another.

## Notes for the lead

- **A broken map takes 90 s a test to report; it was 60 s.** Locally the whole suite runs on. On GitHub it stops after five. In the last three runs on `v2` the job reached the browser tests after 90 to 111 s, so under 8 minutes of failures fits well inside its 20.
- **One commit message says more than was shown.** `8c66c23` says the outlines were counted before any answer had arrived. That was never measured; what was is the 10 in 10 above.
- **The protein page's tests, which I left alone.** `apps/web/e2e/protein-page.ts` keeps a limit of its own, `toBeEnabled({ timeout: 30_000 })` (line 131 here, 147 on that branch at `67ab244`), now shorter than the shared one: remove it. I found no other written limit or fixed wait in its protein, curated, structure and frame tests at that commit. That branch changes none of the files this one changes, and uses neither of the two helpers removed.
- **Disk.** `df -h` showed 24Gi free when this work resumed and 13Gi about an hour later. The floor you set is 12 GB.

## Added after the lead's check: a move that takes too long

The move and fade tests asked that a move pass through the frames in between, and set no limit on how long that may take. Since `3ac5404`, `expectSteady` also counts the frames of the stepped clock in which something changed and fails more than 400 ms of them: 25 frames of 16 ms, or 75 in the region test, which asks for a 1200 ms move. Counting frames leaves the computer's speed out: the 12 tests that call it took the same number at normal speed and slowed 40 times (23 for a 360 ms move, 13 for the 200 ms key steps and the fade, 75 for the region move) and passed both ways. With moves made too long they went red: `MOVE_MS` 3600, `8 failed` at 225 frames; `STEP_MS` 2000, `2 failed` at 125; `FADE_MS` 2000, `1 failed` at 125; `timeline(durationMs * 4)` in `flight`, `11 failed`, the region move at 300 frames. Restored, the three spec files that use `move-frames.ts` gave `53 passed`, and lint, format and types passed. These runs shared the Mac with other suites, as the lead asked, at one-minute loads of 17 to 29. The count does not see a wait before a move starts, or frames partway in which nothing changes.
