# Work order: the loupe

**Phase 4, the interface.** This step starts once the map screen is in `v2`. It builds on:
- the foundation: typefaces, tokens, the frame and the shared pieces;
- region names, read from the release;
- the map engine's mechanisms: hover, picking, animated moves, role dimming, view regions, a spatial index and drawing only when something changes;
- the map screen: the floating frame, the key, the selected protein's panel and its named neighbours.

[Decision 18](../../adr/0018-an-instrument-with-a-loupe.md) made the loupe the interface's signature and has it replace "Compare shapes".

## Goal

At whole-map zoom, a reader can read the proteome without zooming in:

- **Point at a crowd and see who is in it.** On a desktop, a lens follows the pointer. It shows the proteins under it enlarged, in their role colours, and named.
- **See each protein's shape.** Inside the lens, a protein with one checked AlphaFold model is drawn as its simplified backbone from the release ([decision 17](../../adr/0017-show-simplified-backbones-on-the-map.md)). The lens says plainly that an outline shows a shape seen from one side, and that size and orientation cannot be compared between outlines.
- **Select the protein you meant.** The lens's centre marks what a click selects, so a click at whole-map zoom no longer lands on a neighbour.
- **On a phone, tap to look.** A tap at whole-map zoom docks the lens below the map, showing the area around the tap. A tap on a protein inside the lens selects it.
- **Without a pointer.** A keyboard user can open the lens, move it from protein to protein and select from it. A screen-reader user hears who is in it.

## Read first

1. `AGENTS.md`, especially the product rules.
2. `PROJECT.md`, sections 1 to 3 and 6.
3. In `Documents/genomecanvas-2.0-plan.md`: sections 3.6, 4.5 and 4.10. Plan 4.5 uses the word `lens` for data overlays such as confidence. Keep that word free: call this feature the loupe in code and in the command vocabulary.
4. Decisions 13, 16, 17 and 18, and `docs/formats/map-shapes-1.md`.
5. The specimen prototype, `build/design/prototypes/c-specimen.html` and its README, once you have cloned the build folder. Its lens is the model; its bezel and tick marks are not (decision 18).
6. Reports: `map-shape-spike.md`, `map-engine.md`, `interface-foundation.md` and `map-screen.md` in `docs/build/reports/`.

## Decisions already taken

- **The lens is flat:** a plain circle and hairlines, with no glass, bezel, glow or drop shadow (decision 18).
- **Outlines come only from the release's shape pack.**
  - Fetch them by spatial tile, and check each range against its SHA-256 before drawing it (`map-shapes-1`).
  - Draw dots and names first, and outlines as their bytes arrive.
  - A range that fails its check stays as dots. The reason goes where a reader can find it; nothing is drawn in its place.
- **Names come from the release's protein index:** the gene symbol, or the accession where there is none.
- **The lens's position is not a command,** any more than the camera is. Selecting from the lens, and anything else that changes what is selected or filtered, goes through the command vocabulary (decision 13).
- **"Compare shapes" goes.** Its command, its screen and its tests are removed. An old link that asked for it still opens: it shows that protein selected, with the lens over it.

## What to build

The design is yours within decision 18. In particular:

- **The lens on a desktop.**
  - It appears at whole-map zoom and steps aside where the map already draws outlines (decision 17's room rule), since it would add nothing there.
  - Choose the magnification by measurement; the prototype used 12 to 14 times.
  - Names do not overlap. The nearest to the centre are named first, and the lens says how many it left unnamed.
  - A protein with no single checked model is a dot, and the reason is available on hover or focus.
- **The honest note.** One short line beside the lens the first time it opens, and in the help: what an outline shows and what it does not. The wording is yours; the claim must match decision 17.
- **The phone.**
  - A tap at whole-map zoom docks the lens; a tap inside it selects; a close control and Escape put it away.
  - The map keeps at least 80% of the screen while the lens is docked.
  - Targets are 44 pixels.
- **The keyboard.**
  - A key opens the lens, at the selected protein or else at the map's centre.
  - The arrow keys move it to the nearest protein in that direction; Enter selects; Escape closes.
  - After the lens settles, a polite live region says who is in it.
- **A selected protein.** With a protein selected, the lens can rest on it and show its neighbourhood beside the map screen's named neighbours.

## Constraints

- **Budgets.**
  - First-load JavaScript stays within 150 KB gzipped; the loupe can load when it is first needed.
  - Frame time while the lens moves, on the real GPU, full edition, 1440×900 at pixel ratios 1 and 2, must not regress against the map screen's report.
  - Finding what is under the lens takes under 2 ms at the 95th percentile.
  - Nothing is drawn or fetched while the page is idle.
- **Network.** A scripted sweep of the lens across the whole map must not download the whole 5.9 MB shape pack. Record what it does download.
- **Reduced motion.** The lens appears, moves and docks without animation.
- **Ports and data.** Use the ports your starting prompt gives you. Clone the main checkout's ignored build folder with `cp -cR <main checkout>/build ./build`, and never write into the main checkout.

## Not in scope

Data overlays such as confidence or pathogenicity. Aligning or comparing folds. The protein page. The walkthrough.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0 with your ports set, and so does `corepack pnpm e2e:full`.
2. **Pictures** under `docs/build/visuals/loupe/`, at 1440×900 and 375×812 in both themes:
   - the lens over a dense region and over a sparse one;
   - the lens resting on p53;
   - the lens docked on a phone;
   - the keyboard moving through the lens.
3. **The right proteins:** a browser test computes from the points file which proteins lie inside the lens and finds exactly those named or counted.
4. **Names from the release:** a name changed in a test release appears changed in the lens.
5. **A failed range:** a test corrupts one shape range; that tile shows dots and says why, and the other tiles still show outlines.
6. **Aiming:** a test clicks the lens's centre over chosen proteins in dense regions and selects each one. Report the hit rate with and without the lens.
7. **Keyboard only:** a test opens the lens, moves to three proteins, reads the live region, selects one and closes the lens.
8. **Old links:** a "Compare shapes" link from today's app opens the protein with the lens over it.
9. **Accessibility:** no violations in the audits, in both themes, with the lens open.
10. **Measurements** before and after:
    - frame time at pixel ratios 1 and 2;
    - lens query time;
    - bytes fetched over the scripted sweep;
    - work done during 5 idle seconds.
11. **At least six mutations,** each seen to fail a test and then restored.
12. The tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Look at your own screens at both sizes and in both themes as you go. Work on your own branch in your own worktree. Commit there, never rewrite a commit, and do not push; the lead verifies, merges into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: first the second outline detail level, then the lens resting on a selected protein. Do not cut the honest note, the checked ranges, the phone, the keyboard, accessibility or the budgets.

## Report

Write `docs/build/reports/loupe.md` in the format of the earlier reports, with a section on what was learned. Commit it and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
