# Work order: a map screen that owns the page and answers back

**Phase 4, the interface; the first of round two's two steps.** Written on 2026-12-19, brought up to date on 2026-12-22. Already in `v2`:
- the interface's foundation (typefaces, tokens, frame and shared pieces);
- readable region names, each with its evidence and each standing on a protein of its own group;
- the engine's new mechanisms: animated moves, hover, double-click zoom, role dimming, view regions, and recovery from a lost context;
- search by every name that UniProt and HGNC record, and each protein's ten closest proteins, as data that no screen shows yet.

This step rebuilds the map screen on them, in the direction decision 18 chose. The protein page follows once this step is merged. The loupe, which replaces "Compare shapes", comes after launch.

## Goal

The map is the page:
- **It fills the page.** It takes at least 80% of the screen at every width from 360 to 2,560 pixels, including with a protein selected.
- **It invites a first look.** A newcomer can name three regions without opening anything.
- **It answers the hand.** Every control does what a person expects.
- **The selected protein's panel is about biology.** It says what the protein does before it says where the data came from.
- **A link reproduces the view.** It shows what the sender saw.

## Read first

1. `AGENTS.md`, especially the product rules (command vocabulary, kinds of value, keyboard, numbers from the release).
2. `PROJECT.md`, sections 1 to 3 and 6.
3. In `Documents/genomecanvas-2.0-plan.md`: sections 3.4 to 3.6, 4.5 and 4.10.
4. Decisions 13 (the first command), 15 (retained editions), 17 (backbones on the map) and 18 (the direction). Also the pictures in `docs/build/visuals/interface-direction/` and `docs/build/visuals/interface-before/`. The three prototypes are in `build/design/prototypes/` once you have cloned the build folder (see Constraints); open them in a browser and try them. They are mockups: take their behaviour and look, not their code. The instrument (`a-instrument.html`) is the model for this screen.
5. Reports: `docs/build/reports/interface-foundation.md`, `region-names.md`, `map-engine.md` and `names-search-updates.md`. They describe what you build on. Formats: `docs/formats/groups-2.md` (region names and where they stand), `closest-1.md` and `other-names-1.md`.
6. Code: `apps/web/src/atlas-page.tsx`, `atlas-view.tsx`, `focused.tsx`, `find.tsx`, `about.tsx`, `use-view.ts`, `trail-reader.tsx`, and the browser tests in `apps/web/e2e/`.
7. In `docs/build/STATUS.md`, the rows of "Follow-ups noted during verification" that name the map screen step. Each is yours: fix it, or say in the report why not. The same holds for what the "Left open" paragraphs of three records there leave to this step: the interface's foundation, the map engine and the region names.

What an independent review found on 19 December and is still so, to fix:
- The map takes 56% of a 1440×900 screen and 26% of a phone with a protein selected.
- The legend does nothing.
- Nothing deselects a protein.
- The address keeps only `?focus=`.
- On a phone, opening the notes shrinks the map to a blob.
- Zoom buttons are 42 px, two short of the 44 the rules ask for.
- After a mouse click on the map, Enter does nothing.

## Decisions already taken

- **The look and the layout** are decision 18's. Where you depart from it, say why in the report with pictures.
- **Commands.** Every change to what is selected, filtered or focused is a command, validated against the release (decision 13). The camera is the engine's business and is never a command (plan 4.5).
- **A focus link stays a focus link.** `?focus=` links and walkthrough links that work today keep working, and so do links to older editions (decision 15).
- **Region names come from the release**, with the evidence the region-names step put beside them. Nothing names a region in the app's own code.

## What to build

First, in a commit of its own, **longer waits in the browser tests**: in `playwright.config.ts`, an expectation may wait 20 s and a test may take 120 s. These tests draw the map in software on a computer that is often busy, and slowness has failed eight sound runs in two days, most of them at the default wait of 5 s ([`steady-browser-tests`](steady-browser-tests.md)). A wait ends as soon as its condition holds, so a good run gets no slower. A test you write or change waits for the state a reader ends up in. It never needs a frame from the middle of a short move.

A. **The map owns the page.**
   - It fills the frame, and controls float over it.
   - The standing title, the introduction and the notes column go. Their content moves to where a reader looks for it, and nothing true is lost.
   - On a phone, a selected protein opens in the shared sheet. The map stays at least 80% of the screen while the sheet peeks.

B. **A first view you want to touch.**
   - Region names are placed by decision 18's rules: a short set at whole-map zoom, finer names as you zoom in, never covering the selected protein.
   - The key to roles highlights a role on hover or focus and filters to it on selection, through commands. Its counts come from the release and follow what is in view.
   - A scale cue on the map says that close together means similar sequences and that far apart means nothing.
   - The two grey classes recede as decision 18 says.

C. **The map answers the hand.**
   - The cursor and a ring show what a click will select, and the click selects exactly that protein.
   - Escape, a click on empty space and a close control all deselect.
   - Double-click zooms in. Every programmatic move is animated, and jumps under reduced motion.
   - Keyboard mode works however focus arrived, mouse included.
   - Every control has a 44 px target.

D. **A panel about the protein.**
   - Desktop: the shared floating panel, which does not shrink the map. Phone: the shared sheet.
   - It shows, in this order:
     1. its name, gene and role;
     2. the curated function sentence, with its kind and source;
     3. a small drawing of its backbone, where the release has one;
     4. its closest proteins, marked as predicted: the release's list of ten (`loadClosest` in `packages/query`). The map keeps only about half of them nearby, so the list and the map never pass one off as the other;
     5. one clear way to its full page.
   - Sources sit behind one "where this comes from" control, not a caption on every field.
   - On the map, those of the ten that are in view are named in ordered callouts with leader lines, one name per line (decision 18).
   - In the sample the ten come from the sample's own 200 proteins, and the panel says so. An older edition has no such list, and the panel leaves it out.
   - A protein with no position says why in one line, from the release.

E. **The address carries the view.**
   - The selected protein, the role filter and the region of the map in view (the engine's view region) are in the address.
   - Opening the link at another screen size shows the same region and selection.
   - Back and Forward step through selections and filters, not through every pan.

F. **One command bar.** The header's search becomes the command bar decision 18 describes:
   - It finds proteins (today's search as it is, with the name that matched and the count of a shortened list), regions by name, and roles.
   - It runs the map's actions (show every protein, filter to a role, clear the filter).
   - It opens a protein's page.
   - "/" and the platform's usual shortcut open it.

Never:
- draw an unplaced protein anywhere;
- name a region in the app's code, or show a number the release did not supply;
- show a raw identifier, enum value or internal state as words;
- let a link reopen a different protein than it named.

## Constraints

- **Budgets.** First-load JavaScript stays within 150 KB gzipped; it is 123.3 KB now. Search answers within 30 ms at the 95th percentile on the full edition (`docs/commands.md` names the script). Frame time on the real GPU, full edition, 1440×900 at pixel ratio 2, must not regress against the engine step's report.
- **Ports and data.** Use the ports your starting prompt gives you. Clone the main checkout's ignored build folder with `cp -cR <main checkout>/build ./build`, and never write into the main checkout.
- **Files.** Leave the protein page's files and stylesheet as they are; its own step comes next. If you need a change in a shared piece from the foundation, make it small, and name it in the report.
- **Release data.** Nothing in `forge/` changes, so both editions keep their bytes.
- **This Mac is shared** with other projects. Start a browser suite at a load below about 25 (`sysctl -n vm.loadavg`), run one at a time, and write the load beside every result. No other step is changing the browser tests while you work.

## Not in scope

The protein page. The loupe, which a later step builds and which replaces "Compare shapes"; leave "Compare shapes" working until then. The walkthrough's words and steps; its place on the new screen is yours, and it keeps working at both sizes with Previous and Next in reach. The engine's internals, apart from wiring. Region names themselves.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0, with your ports set. The full-edition browser checks pass too (`corepack pnpm e2e:full`, with the full release in your build folder). List every browser test that was there before and is now removed or changed, with what covers its behaviour today.
2. **The map's share of the screen**, from a browser test:
   - at 360×640, 375×812, 768×1024, 1440×900 and 2560×1440;
   - with nothing selected and with p53 selected;
   - at least 80% in every case.
3. **Pictures** under `docs/build/visuals/map-screen/`, at 1440×900 and 375×812 in both themes, beside the matching "before" pictures:
   - the first view;
   - hover;
   - p53 selected;
   - a role filtered;
   - the phone sheet at each of its heights;
   - the command bar.
4. **A link round trip:** a browser test opens a shared address at a different screen size and finds the same protein, filter and region.
5. **Keyboard only:** a test selects a protein, filters a role, deselects, and opens a protein's page without a pointer.
6. **Deselecting:** Escape, an empty click and the close control each deselect, in a test.
7. **Aiming at whole-map zoom:** a test clicks the drawn centre of chosen proteins and checks that each one is selected.
8. **Numbers from the release:** a test changes a count and one of the ten closest in a test release, and finds both changes on screen.
9. **Accessibility:** no violations in the audits, in both themes, with a protein selected and with the command bar open.
10. **Budgets** before and after: first-load JavaScript, search time and frame time.
11. **At least six mutations**, each seen to fail a test and then restored.
12. The tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Look at your own screens at both sizes and in both themes as you go, not only at the end.

**Stop once, half way, to show it.** When A to D stand in a first complete version, before you polish them, commit it with its pictures: the first view, p53 selected and a role filtered, at both sizes and in both themes. End your turn with a reply that begins with `HALFWAY`: where the pictures are, what you decided, and what you are not yet happy with. The lead looks, shows the owner and answers in the same chat. Then finish the step.

Work on your own branch in your own worktree. Commit there, never rewrite a commit, and do not push; the lead verifies, merges into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: the command bar's actions (keep its search), then the backbone drawing in the panel. Do not cut the 80% rule, deselection, the link round trip, keyboard use, accessibility or the budgets.

## Report

Write `docs/build/reports/map-screen.md` in the format of the earlier reports, with a section on what was learned. Commit it and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
