# Work order: a protein page worth reading

**Phase 4, the interface; the second of round two's two steps.** Written on 2026-12-19, brought up to date on 2026-12-23. It builds on the map screen (`map-screen`), the foundation, the search by every recorded name and the lists of closest proteins, which are all in `v2`. This step redesigns the protein page in the direction decision 18 chose.

## Goal

Someone who arrives at `/p/P04637` from a shared link sees, above the fold:
- what p53 is and what it does;
- its predicted shape, which they can turn;
- where it sits among its neighbours.

They can then follow any claim to its source in one step. A working biologist trusts the page because every value says what kind of value it is and where it came from. Engineering detail no longer crowds the biology.

## Read first

1. `AGENTS.md`, especially the product rules.
2. `PROJECT.md`, sections 1 to 3 and 6.
3. In `Documents/genomecanvas-2.0-plan.md`: section 3.6, section 4.10, and Phase 4's "Done when".
4. Decisions 15 (retained editions), 16 (independent AlphaFold models) and 18 (the direction), with the pictures in `docs/build/visuals/interface-direction/` and `docs/build/visuals/interface-before/`. The three prototypes are in `build/design/prototypes/` once you have cloned the build folder (see Constraints); open them in a browser and try them. They are mockups: take their behaviour and look, not their code. The loupe's plate (`c-specimen.html?view=protein&protein=P04637`) is the model for this page.
5. `docs/build/reports/interface-foundation.md`, `names-search-updates.md` and `map-screen.md`, and the formats the page reads: `docs/formats/curated-records-1.md`, `backbones-1.md`, `closest-1.md` and the structure and annotations formats.
6. Code:
   - `apps/web/src/protein-page.tsx` and every `protein-*.tsx`;
   - `backbone-plate.tsx` and `backbone-drawing.ts`;
   - their stylesheets and their browser tests;
   - `apps/web/src/protein-record.ts` and `apps/web/worker/protein-preview-data.ts`;
   - what the map screen left for you to use, all in `apps/web/src/`: `use-closest.ts` (the ten closest, loaded and checked), `locator.tsx` (the whole map in small), `small-backbone.tsx`, `role-colours.ts` and `function-sentence.ts`.
7. In `docs/build/STATUS.md`, the rows of "Follow-ups noted during verification" that name the protein page step. Each is yours: fix it, or say in the report why not.

What an independent review found on 19 December and is still so, to fix:
- At 1440×900 the structure starts about 977 px down, below the fold.
- The complete function text is a wall of unlinked "(PubMed:...)" ids.
- Features, and titin's 166 pieces, are chosen from very long native drop-down lists.
- Hovering a residue shows nothing.
- Map coordinates, row numbers and SHA-256 values are prominent.
- There are no neighbours and no small map.
- With everything open the p53 page is 10,227 px tall.

## Decisions already taken

- **The look** is decision 18's.
- **The text is UniProt's.** The page shows curated text as UniProt wrote it, from the exact edition in the address (decision 15). It may link and format that text, but never rewrites it.
- **A link means the same thing.** An edition link keeps opening the same record and evidence. A link from before this step still works.
- **It works without graphics.** The page reads well without WebGL and without JavaScript-drawn figures. The preview served to link readers before any script runs stays correct.

## What to build

A. **Above the fold** at 1440×900 and at 375×812:
   - the name, gene and role;
   - the curated function sentence with its kind;
   - the structure, interactive: beside the title on a wide screen, directly after the function sentence on a phone;
   - two or three key facts that come from the release (for example length, and a summary of model confidence).

B. **The frame's search and working navigation.** They came with the foundation; keep them working. "Show on the map" opens the map with this protein selected.

C. **A residue readout.** Hovering or tapping a residue, on the structure or on a sequence track, shows:
   - its number and amino acid;
   - the model's confidence there, marked as predicted;
   - the curated features that cover it.

D. **A sequence track.** Features are drawn along the sequence in place of the long drop-down lists. Choosing one highlights it on the structure. A protein in many pieces, such as titin, gets a compact way to move between pieces.

E. **Function text you can follow.** Citations become links to the cited article, through a stable public resolver such as PubMed or Europe PMC. Evidence codes are said in words. The text itself stays verbatim.

F. **Neighbours.** Its closest proteins, marked as predicted:
   - the release's list of ten (`loadClosest` in `packages/query`), which compares whole sequence summaries, with a note saying so;
   - shown as a short list with role colours and a small locator map (`locator.tsx`), on which some of the ten are far away, because the map keeps only about half of them nearby;
   - each linking to its own page and to the map;
   - in the sample, with a note that the ten come from the sample's own proteins, and left out in an older edition that has no list.

G. **Data and provenance.** One section at the end holds:
   - row numbers;
   - coordinates;
   - file hashes;
   - edition identifiers;
   - the method notes.

   It is closed by default, complete, and linked from every value that needs it.

H. **A page that waits only for its own protein.** Today the page fetches the map's points and the whole index of names, 3.2 MB before compression, before it shows a word about the protein, and the Worker reads the same index to write one link preview. Cloudflare's free plan allows 10 ms of processor time for a request. Measure both first, on slow 4G and in the Worker. Then read one protein's name, gene, role and length by a small range request, as `closest-pack` is read, and fetch the index when the reader goes to the search. If that needs a new file in the release, this step adds it, with its format page, its tests and new checksums for both editions; older editions keep working from the index.

Never:
- rewrite or summarise curated text;
- show a value without its kind;
- show a number the release did not supply;
- break an edition link or the link preview;
- show a raw identifier, enum value or internal state as words.

## Constraints

- **Plan Phase 4's own bar for this page:** Lighthouse performance at least 90 and accessibility at least 95 on a protein page, in a production build. Every figure opens its source. Nothing breaks from 360 to 2,560 px.
- **First-load JavaScript** stays within 150 KB gzipped. It stands at 142.6 KB after the map screen, so code only this page needs loads with this page.
- **Type** for a page opened directly stays within 100 KB; today it is 126,272 bytes.
- **Ports and data.** Use the ports your starting prompt gives you. Clone the main checkout's ignored build folder with `cp -cR <main checkout>/build ./build`, and never write into the main checkout.
- **Files.** Leave the map screen's files and stylesheet as the step before left them. If you need a change in a shared piece from the foundation or the map screen, make it small, and name it in the report.
- **Browser tests.** Yours are `protein-page*`, `protein-preview*`, `curated-page*`, `structure-page*` and `frame.spec.ts`, in `apps/web/e2e/` and `apps/web/e2e-full/`. A small step, [`steady-browser-tests`](steady-browser-tests.md), may run beside this one. It owns the other tests, `helpers.ts`, `map-state.ts` and both Playwright settings files. If your change breaks one of those tests, make the smallest mend and name it in the report. Put helpers of your own in a new file. A test you write waits for the state a reader ends up in, never for a frame from the middle of a short move.
- **This Mac is shared** with other projects. Start a browser suite at a load below about 25 (`sysctl -n vm.loadavg`) with a fifth of the memory free (`memory_pressure -Q`), run one at a time, and write the load beside every result. The first step of `e2e:full` starts a program for each of 99 files, so run it when the Mac is calm.

## Not in scope

The map screen. "Compare shapes" and the walkthrough. New data in the release, apart from the small file that H may need: if something else you want is not there, show what is and name the gap in the report.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0, with your ports set. The full-edition browser checks pass too (`corepack pnpm e2e:full`). List every browser test that was there before and is now removed or changed, with what covers its behaviour today.
2. **Pictures** under `docs/build/visuals/protein-page-design/`, beside the matching "before" pictures:
   - the top of the p53 (P04637), BRCA1 (P38398) and titin (Q8WZ42) pages;
   - at 1440×900 and 375×812, in both themes;
   - plus the residue readout, a selected feature on the track, and the provenance section open.
3. **Above the fold:** a browser test finds the function sentence and the structure inside the first screen at 1440×900 and at 375×812.
4. **Lighthouse** scores for the p53 and titin pages in a production build: performance at least 90, accessibility at least 95. Give the command and the scores. Beside them, before and after: the bytes and the time on slow 4G until the function sentence shows, and the Worker's processor time for one link preview on a cold start.
5. **Every figure opens its source:** a test walks the page's figures and checks that each links to its source.
6. **Edition links and previews:** an edition link from before this step opens the same record, and the link preview is unchanged (existing tests pass).
7. **Citations:** a test finds each PubMed id in p53's function text as a working link, and the text otherwise identical to the release's.
8. **No graphics:** the page reads with WebGL unavailable (an existing or new test).
9. **At least six mutations**, each seen to fail a test and then restored.
10. The tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Look at your own pages at both sizes and in both themes as you go. Try the page yourself by hand, with proteins picked at random and not only p53: in the map screen step that found faults that every test had passed.

**Stop once, half way, to show it.** When A, C, D and F stand in a first complete version, before you polish them, commit it with its pictures: the top of the p53, BRCA1 and titin pages, a residue read out and a feature chosen on the track, at both sizes and in both themes. End your turn with a reply that begins with `HALFWAY`: where the pictures are, what you decided, and what you are not yet happy with. The lead looks, shows the owner and answers in the same chat. Then finish the step.

Work on your own branch in your own worktree. Commit there, never rewrite a commit, and do not push; the lead verifies, merges into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`:
1. the locator map;
2. the compact piece navigator for multi-piece proteins (keep a working way to choose a piece);
3. the residue readout on the sequence track (keep it on the structure).

Do not cut the above-the-fold layout, the provenance section, citations, Lighthouse, accessibility or the budgets.

## Report

Write `docs/build/reports/protein-page-design.md` in the format of the earlier reports, with a section on what was learned. Commit it and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
