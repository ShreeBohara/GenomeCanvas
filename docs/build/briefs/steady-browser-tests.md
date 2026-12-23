# Work order: a red browser test means the app is wrong, never that the computer was slow

**A small step beside round two, written on 2026-12-22 and brought up to date on 2026-12-23, after the map screen.** The browser tests draw the map in software, and some of them depend on how fast that happens. In two days they spoiled eight runs, and a unit test spoiled three more in the same way. Each time the app was right, and each time someone had to find that out by hand.

## Goal

On a slow or busy computer the browser tests take longer and still pass. When the app is wrong they still fail.

## What was found

| Run | Computer | Failed only by slowness |
|---|---|---|
| The review, 21 December | this Mac, load 74 to 93 on 11 cores | `commands.spec.ts` 10 and 47 |
| Publishing by hand, 21 December | this Mac, load 40 to 170 | 8 of 157: `map-engine.spec.ts` 713; `trail.spec.ts` 243, 249, 272, 299, 326, 341, 380 |
| The same code again, stopped early | this Mac, still busy | 7 of the first 75: `atlas.spec.ts` 7 and 15; `map-engine.spec.ts` 142 (three of its four moves), 252 and 318 |
| The push of `7a61b2f`, 22 December | GitHub's runner, two workers | `map-engine.spec.ts` 169 (a second run of the same commit passed, and so did a repeat) |
| The data step on `d225229`, 22 December, twice | this Mac, load 57 and 65 | `map-shapes.spec.ts` 92 both times, `map-engine.spec.ts` 186 once |
| The merge of the data step (`fb91e1a`), 22 December, twice | this Mac, load 64, then 150 to 181 | the unit test `packages/engine/src/point-index.test.ts` 83: up to 11.5 s against Vitest's limit of 5 s |
| The same commit, its browser tests | this Mac, load 37 to 49 | 6 of 163, all in `map-engine.spec.ts`: 142 (the arrow key), 169, 186, 211, 252 and 318 |
| The same commit on the full atlas, just after a restart | this Mac, load 8 to 22 | 1 of 48, the first to draw the map: `full.spec.ts` 20, stopped at `openAtlas` |
| The map screen's last check (`bd66207`), 23 December | this Mac, load 23 to 47 | 1 of 217: `map-engine.spec.ts` 147, the arrow key, two positions of the three it needs |

The line numbers in this table and below are those of 22 December, except in the last row. In the merged code the four moves of `map-engine.spec.ts` are at 147, the next two at 174 and 191, and the region at 718; the test in `commands.spec.ts` is at 145, and the outlines in `map-shapes.spec.ts` at 96.

There are three causes.

1. **Five seconds for every wait,** until the map screen step. It set 20 s for a wait and 120 s for a test in `playwright.config.ts`, and 60 s for the first drawn frame in `openAtlas`. The runs above, but for the last, had Playwright's default of 5 s. Five of the seven `trail.spec.ts` failures stopped at one line, `openAtlas` in `helpers.ts:17`, which waits for the first frame with points on it. The other two waited for a heading.
2. **A frame from the middle of a very short move.** A step takes 200 ms and a longer move 360 ms (`packages/engine/src/motion.ts`). `startRecordingCameras` notes the camera on every real animation frame, and the tests ask for at least three positions. One stall longer than the move leaves two: where it was and where it ends. `map-engine.spec.ts` 713 already asks for a move of 1,200 ms "so a busy machine still shows frames in between", and lost them all the same.
3. **A count read while the view still moves.** `map-shapes.spec.ts` 92 zooms out and reads the number of outlines once, as soon as every point is drawn. The view can still be close enough then for outlines to belong there. The data step repeated it alone: it failed 5 of 40 times on `ebc1394`, before that step changed anything. Once the zoom had ended the number was 0 in all 30 runs it watched, so the map is right. The test should wait for the view to settle, and must still fail if outlines come back afterwards.

These tests need a frame from the middle: `map-engine.spec.ts` 142 (four moves), 169, 186 and 713, and `commands.spec.ts` 139.

## Read first

1. `AGENTS.md`, and `PROJECT.md` sections 1 to 4.
2. `apps/web/playwright.config.ts` and `playwright.full.config.ts`, `apps/web/e2e/helpers.ts` and `map-state.ts`, and the tests named above.
3. `packages/engine/src/motion.ts` and `frame-loop.ts`: a move's clock starts on the first frame that reads it.

## Decisions already taken

- **No retries.** A test that passes on the second try hides a real fault as well as a slow computer.
- **No test is removed, skipped or weakened.** Where a test changes, it says at least as much about the app as before.
- **Nothing outside the tests changes.** The app gets no switch, no slower move and no hook for this.

## What to build

A. **Moves on a clock the test drives.** Playwright's `page.clock` replaces `requestAnimationFrame` and `performance` as well as the timers, so a test can stop time, press the button, and run the page on one frame at a time. A move of 200 ms is then the same dozen frames on every computer, and the tests can say more than "at least three": each position lies further along the way, and the last is exactly where a jump lands. Check that this works with the map's own loop and with WebGL. If it does not, find another way that does not depend on speed, and say why.

B. **One place that says how long a wait may take,** in `playwright.config.ts`, long enough for a very slow computer, with the time a whole test may take set to match. The map screen step began this; see what it leaves. A wait ends as soon as its condition holds, so a good run gets no slower. Then look at the fixed waits (`waitForTimeout`) and the timeouts written into single tests, and change the ones that slowness can turn red. Do the same for the unit tests, whose limit is Vitest's default of 5 s: `point-index.test.ts` 83 checks the index against a plain sort of every point, for every query.

C. **Mend `map-shapes.spec.ts` 92, and look for the same three causes in the other browser tests,** the ones in `e2e-full` included. List what you find, and fix what is inside your files.

## How to show it

Slow the page down, not the Mac: Chromium's `Emulation.setCPUThrottlingRate`, as in `apps/web/scripts/measure-engine-load.mjs`. Find a rate at which today's tests fail in the ways listed above. Then show the same tests at the same rate after your change. The slowing is for your measurements; it does not become part of the normal run.

## Constraints

- **Ports.** `GC_DEV_PORT=5186` and `GC_PREVIEW_PORT=4186` for every server and browser test.
- **Data.** `cp -cR <main checkout>/build ./build` gives you both built editions as an instant APFS clone. Never write into the main checkout or its `build/` folder.
- **This Mac is shared** with other projects. Run one browser suite at a time, and note the load beside every result.

## Files

Yours: `apps/web/playwright.config.ts`, `apps/web/playwright.full.config.ts`, and in `apps/web/e2e/` the files `helpers.ts`, `map-state.ts`, `map-engine.spec.ts`, `commands.spec.ts`, `trail.spec.ts`, `map-shapes.spec.ts` and any other test that needs B or C. For the unit tests, the Vitest settings of `apps/web` and the packages.

The protein page step (`protein-page-design`) may be running beside this one. It owns the browser tests of that page, in `apps/web/e2e/` and `apps/web/e2e-full/`: `protein-page*`, `protein-preview*`, `curated-page*`, `structure-page*` and `frame.spec.ts`. Leave them alone, and list in the report what you would change there. The rest are yours.

## Not in scope

Anything in `src/`. Frame times, load times and Lighthouse, which have their own scripts and budgets. Making the tests faster.

## Done when

Give the command and the last lines of its output for each.

1. With your ports set, `corepack pnpm check:all` exits 0 on one commit, with at least the 217 browser tests of today and no retries.
2. A table of every test that failed at the chosen slowing before the change, with its result after it, at the same rate.
3. The tests that changed go red, and are restored, for each of these: a move that jumps to its end; a move that stops short of its target; a move that first goes the wrong way; outlines that come back after the zoom out; and a map that never draws, which has to fail within the time a wait may take.
4. The time of a full run before and after, with the load beside it.
5. The tree is clean, the commits are small, and nothing is pushed.

## How to work

Decide and document; do not stop to ask. Where the facts disagree with this order, the facts win: say what you found. Commit on your own branch in your own worktree and do not push. The lead verifies your work and merges it into `v2` when the owner agrees.

If the step runs long, do B first, then A for the tests that have failed, then C, and report `STATUS: PARTIAL`.

## Report

Write `docs/build/reports/steady-browser-tests.md` in the format of the earlier reports, with a section on what was learned, commit it, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
