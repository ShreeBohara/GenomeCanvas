# Work order: the interface's foundation

**Phase 4, the interface.** Decision 18 chose the interface's direction. This step lays its foundation: typefaces, tokens, the app's frame and the shared pieces. Two later steps, the map screen and the protein page, build on it at the same time in separate worktrees. So this step also splits the stylesheet by screen, so that those two steps never edit the same file.

## Goal

Every screen takes its type, colour, spacing and motion from one small set of tokens that carry out decision 18, inside a slim, accessible frame. The map, the protein page and the walkthrough look like one product. Nothing a reader sees changes its meaning.

## Read first

1. `AGENTS.md`, especially the product rules.
2. `PROJECT.md`, sections 1 to 3 and 6.
3. In `Documents/genomecanvas-2.0-plan.md`: sections 3.6 and 4.10.
4. Decision 18 (`docs/adr/0018-*.md`) and its pictures in `docs/build/visuals/interface-direction/`. Also the pictures of today's screens in `docs/build/visuals/interface-before/`. The three prototypes are in `build/design/prototypes/` once you have cloned the build folder (see Constraints); open them in a browser and try them. They are mockups: take their behaviour and look, not their code.
5. Code:
   - `packages/ui`, including the colour-vision and token tests.
   - `apps/web/src/styles.css` and the per-screen stylesheets.
   - `router.tsx` (the root route), `atlas-page.tsx`, `protein-page.tsx`, `trail-reader.tsx` and `find.tsx`.

## Decisions already taken

- **Direction.** Decision 18's direction, its three typefaces and its colour rules.
- **Data colours.** The ten role colours keep their colour-vision tests. Change one only with a reason and with the tests passing.
- **Fonts are served from our own origin.** No third-party font service, for privacy and for offline reading. Load them so that text is never invisible while a font downloads.
- **Stack.** React 19, Vite, TanStack Router and Tailwind 4 stay.

## What to build

A. **Typefaces.** Serve the three families decision 18 names, subset to what the app needs, with each licence recorded where the project records third-party licences.

B. **Tokens in `packages/ui`.** For both themes:
   - neutrals and the one accent;
   - a type scale;
   - spacing and radii;
   - elevation for surfaces that float over the map;
   - motion durations and easing, all zero under reduced motion;
   - stacking layers.

   Map them into Tailwind. A test fails if any text-on-surface pair the app uses falls below WCAG AA in either theme.

C. **The frame.**
   - On the map, the frame is decision 18's floating command bar: the GenomeCanvas mark as a link home, the search and the theme. On every other page it is a slim bar with the same parts and a way back to the map.
   - `header`, `nav` and `main` landmarks.
   - A skip link that is the first thing Tab reaches.
   - The map, the protein page and the walkthrough all sit in this frame.
   - The theme follows the system. If you add a manual switch, it persists and is reachable by keyboard.

D. **Shared pieces the next steps need**, each usable by keyboard and by touch:
   - a floating panel;
   - a phone sheet that rests at a peek, half or full height and can be dragged, or moved by keyboard;
   - an icon button with a 44 px target;
   - a disclosure;
   - a tooltip;
   - the value-kind marker (measured, curated, predicted, generated) that every shown value uses.

   Add a development-only page that shows each piece in both themes, behind the existing development switches. It never ships to visitors.

E. **Stylesheets split by screen:** frame, map, protein page and walkthrough. Today's screens keep working and look as they did, apart from the new type and tokens.

Never:
- load a font, script or style from a third-party origin;
- drop below AA for any text in either theme;
- change a role colour without its colour-vision tests passing;
- change what a value means or where its number comes from.

## Constraints

- First-load JavaScript stays within 150 KB gzipped (`corepack pnpm budget`). Report the font bytes the first view downloads; keep them at most 100 KB.
- Data: if a browser test needs the full edition, clone the main checkout's ignored build folder with `cp -cR <main checkout>/build ./build` (instant). Never write into the main checkout.
- Ports: use the `GC_DEV_PORT` and `GC_PREVIEW_PORT` your starting prompt gives you for every server and browser-test run.

## Not in scope

The map screen's layout and behaviour, and the protein page's layout; the next steps do those. The walkthrough's content. The engine. Region names.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0, with your ports set.
2. Pictures, committed under `docs/build/visuals/interface-foundation/`, of the map, the p53 page and the walkthrough at 1440×900 and 375×812 in both themes, beside the matching "before" pictures. Also one picture of the development page.
3. The AA test, seen to fail when a token is darkened or lightened past the threshold, then restored.
4. Text renders in the fallback font when font files are blocked (a browser test that blocks them), and the first view's font bytes are measured.
5. No violations in the existing accessibility audits, extended to the frame, in both themes.
6. A keyboard test: from page load, Tab reaches the skip link first, and activating it moves focus into the main content.
7. First-load JavaScript, before and after.
8. At least four mutations, each seen to fail a test and then restored.
9. The tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Where decision 18 is silent, choose what serves the plan's section 3.6 and say so in the report. Work on your own branch in your own worktree. Commit there, never rewrite a commit, and do not push; the lead verifies, merges into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: the development page, then a manual theme switch. Do not cut the AA test, landmarks, the skip link, the stylesheet split or the budgets.

## Report

Write `docs/build/reports/interface-foundation.md` in the format of the earlier reports, with a section on what was learned. Commit it and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
