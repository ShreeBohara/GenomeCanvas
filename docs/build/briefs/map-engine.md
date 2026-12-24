# Work order: a map engine that answers the hand and survives the device

**Phase 4, the interface.** `packages/engine` draws all 20,324 placed proteins as points, and their simplified backbones where there is room, in two instanced draw calls on WebGL 2 through three.js. It measured 59.9 frames a second at 1440×900 on an M3 Pro. An independent review found that it does little when touched, breaks when the device takes the graphics context away, and does avoidable work on every frame. This step gives the engine the mechanisms the new map screen needs and makes it sturdy. The map screen step that follows wires these mechanisms to the interface; it starts as soon as section A below is committed, so do A first.

## Goal

Pointing, clicking, zooming and moving around the map feel immediate and predictable on a laptop and a phone. The map never goes blank because a phone backgrounded the tab or the GPU reset. Every programmatic move is a continuous, explanatory motion, or an instant jump when the system asks for reduced motion. The engine spends nothing when nothing changes.

## Read first

1. `AGENTS.md`, especially the product rules (command vocabulary, reduced motion, keyboard) and "measure, then claim".
2. `PROJECT.md`, sections 1 to 3 and 6, and the December 3 record in `docs/build/STATUS.md` (how frame time was measured).
3. In `Documents/genomecanvas-2.0-plan.md`: sections 3.6, 4.5 and 4.7.
4. Decision records 13 (the first command) and 17 (simplified backbones on the map). `docs/formats/map-shapes-1.md`.
5. `packages/engine/src/` in full, `apps/web/src/atlas-view.tsx`, `atlas-shapes.ts`, and the browser tests that read the map (`apps/web/e2e/atlas.spec.ts`, `map-shapes.spec.ts`, `commands.spec.ts`).

The review's notes, to confirm or overturn: there is no handler for `webglcontextlost` or `webglcontextrestored` anywhere; the app passes the full `devicePixelRatio` to `atlas.resize` (`atlas-view.tsx` near lines 333 and 395), so a 3× phone draws nine times the pixels; `onFrame` writes eight `data-` attributes and re-places every group label on every frame; there is no double-click zoom and the cursor never changes; `compareRow` sets the camera directly with no motion; a click at whole-map zoom takes the nearest protein within 15 px (`atlas.ts` near line 144), so the reader often gets a neighbour of the dot they aimed at; `visibleTraceRows` builds a string-keyed map over all points on each call, and `comparisonZoom` scans every placed point.

## Decisions already taken

- **Panning and zooming are the engine's own business.** Commands say what, never how; camera poses are not part of the vocabulary (plan 4.5, rule 4). Do not route the camera through commands.
- **Two draws.** Points and backbones stay at no more than two draw calls per frame.
- **WebGL 2.** No WebGPU in this step.
- **Reduced motion** turns every animated move into a jump.

## What to build

A. **The mechanisms the map screen needs** (commit these first, in small steps):
   1. Every programmatic camera move is animated, by default within 400 ms, from where the camera is to where it is going: focusing a protein, comparing shapes, fitting the whole map, the zoom buttons. Reduced motion jumps.
   2. Double-click or double-tap zooms in about that point; keyboard zoom keeps working.
   3. The engine tells its host which protein is under the pointer, so the host can change the cursor and show a hover ring; drawing that ring is the engine's job. Make what a click selects agree with what the hover shows, and fix the "you get a neighbour" problem at whole-map zoom with evidence (for example, how often a click on a dot's centre selects that dot, before and after).
   4. Dim or hide every point outside a given set of roles (the legend's highlight and filter), cheaply, without rebuilding buffers, animated when motion is allowed.
   5. Show a given region of the map on any screen size (centre and extent in map units), and report the region in view, so the screen step can decide whether a link carries it.

B. **Sturdiness:** recover from a lost WebGL context without a reload, rebuilding GPU resources from data the engine already holds; cap the drawing buffer's pixel ratio (choose the cap with measurements of frame time and sharpness at ratios 1, 2 and 3); and render on demand: nothing redrawn and no host callback when nothing changed.

C. **Less work per frame:** the host learns about camera changes through a cheap notification rather than a per-frame callback that it must diff; trace selection and comparison zoom use a spatial index instead of scanning or building maps over every point. Keep test instrumentation out of the visitor's per-frame path; tests can read state on demand.

D. **The engine's size (decide with evidence; cut first if long).** The engine chunk is 543,870 bytes raw and 135,201 gzipped, almost all three.js, for two instanced draws with hand-written shaders, and the map cannot draw without it. Measure what it costs a visitor (download and parse on a throttled CPU and network). If drawing with WebGL 2 directly is clearly better, do it behind the same `Atlas` interface; if not, say why with the numbers.

Never: draw a protein that has no position; let a point or shape appear at a made-up position during or after recovery; break the existing keyboard map controls; leave a requestAnimationFrame loop running when nothing moves.

## Constraints

- Frame time must not regress. Use the existing measurement scripts (`docs/commands.md`): before and after, same machine, nothing else running, 1440×900 at pixel ratio 1 and 2, on the full edition.
- Data: clone the main checkout's ignored build folder with `cp -cR <main checkout>/build <your worktree>/build` (an APFS clone, instant). Never write into the main checkout or its `build/` folder.
- Ports: set the `GC_DEV_PORT` and `GC_PREVIEW_PORT` your starting prompt gives you for every server and browser-test run.
- In `apps/web`, change only what is needed to use and test the new mechanisms (for example the pixel ratio, the per-frame callback, double-click and the cursor). The next step rebuilds the map screen's layout; do not restyle anything.

## Not in scope

The map screen's layout, panels, legend design, address format and label placement; region names; the protein page; the walkthrough; changing what a "focus" or "compare-shapes" command means.

## Done when

Give the command and the last lines of its output for each.

1. In your worktree: `corepack pnpm check:all` exit 0, with your ports set.
2. A browser test that forces context loss (`WEBGL_lose_context`) and restoration and checks that the same proteins are drawn at the same positions afterwards, with no reload.
3. Frame-time measurements before and after (median and slowest 1%) at pixel ratios 1 and 2 on the full edition, and the drawing-buffer size at ratio 3 with your cap.
4. Evidence that an idle map does no work: no frames drawn and no host callbacks over a five-second idle period, from a test.
5. The pick accuracy measurement from A3, before and after.
6. Tests for each mechanism in A, including reduced motion jumping and an animated move ending exactly at its target.
7. At least six mutations, each seen to fail a test and then restored, including: context restoration skipped, the pixel-ratio cap removed, the wheel direction reversed (the review found this one survives today), an animation that ends short of its target, a dimmed role drawn at full strength, and an idle loop left running.
8. If you did D: the engine chunk's size and the measured load cost before and after; if not, the measurements behind the decision.
9. The tree is clean and the commits are small.

## How to work

Decide and document; do not stop to ask. A choice with lasting consequences (for example replacing three.js) gets a decision record in `docs/adr/`. Work on your own branch in your own worktree. Commit there and do not push; the lead verifies, merges into `v2` and pushes. Tell the lead (in a commit message beginning `A done:`) when section A is complete, because the map screen step waits for it.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: D, then the spatial index. Do not cut A, context-loss recovery, the pixel-ratio cap, render on demand or the measurements.

## Report

Write `docs/build/reports/map-engine.md` in the format of the earlier reports, with a section on what was learned, commit it, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
