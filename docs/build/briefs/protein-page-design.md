# Work order: a protein page worth reading

**Phase 4, the interface.** The interface's foundation (typefaces, tokens, frame and shared pieces) is in `v2`. This step redesigns the protein page on it, in the direction decision 18 chose. A separate step rebuilds the map screen at the same time in another worktree.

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
5. `docs/build/reports/interface-foundation.md`, and the formats the page reads: `docs/formats/curated-records-1.md`, `backbones-1.md` and the structure and annotations formats.
6. Code:
   - `apps/web/src/protein-page.tsx` and every `protein-*.tsx`;
   - `backbone-plate.tsx` and `backbone-drawing.ts`;
   - their stylesheets and their browser tests.

What an independent review found on today's page, to fix:
- At 1440×900 the structure starts about 977 px down, below the fold.
- There is no search on the page. The logo and breadcrumb are plain text.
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

B. **The frame's search and working navigation.** The mark and the breadcrumb are links. "Show on the map" opens the map with this protein selected.

C. **A residue readout.** Hovering or tapping a residue, on the structure or on a sequence track, shows:
   - its number and amino acid;
   - the model's confidence there, marked as predicted;
   - the curated features that cover it.

D. **A sequence track.** Features are drawn along the sequence in place of the long drop-down lists. Choosing one highlights it on the structure. A protein in many pieces, such as titin, gets a compact way to move between pieces.

E. **Function text you can follow.** Citations become links to the cited article, through a stable public resolver such as PubMed or Europe PMC. Evidence codes are said in words. The text itself stays verbatim.

F. **Neighbours.** Its nearest proteins, marked as predicted:
   - by the model's sequence summary (the release's compact vectors), or by the map if that is what the release supports;
   - with a note saying which;
   - shown as a short list with role colours and a small locator map;
   - each linking to its own page and to the map.

G. **Data and provenance.** One section at the end holds:
   - row numbers;
   - coordinates;
   - file hashes;
   - edition identifiers;
   - the method notes.

   It is closed by default, complete, and linked from every value that needs it.

Never:
- rewrite or summarise curated text;
- show a value without its kind;
- show a number the release did not supply;
- break an edition link or the link preview;
- show a raw identifier, enum value or internal state as words.

## Constraints

- **Plan Phase 4's own bar for this page:** Lighthouse performance at least 90 and accessibility at least 95 on a protein page, in a production build. Every figure opens its source. Nothing breaks from 360 to 2,560 px.
- **First-load JavaScript** stays within 150 KB gzipped. Code only this page needs loads with this page.
- **Ports and data.** Use the ports your starting prompt gives you. Clone the main checkout's ignored build folder with `cp -cR <main checkout>/build ./build`, and never write into the main checkout.
- **Files.** Stay out of the map screen's files and stylesheet; the map screen step is editing them at the same time. If you need a change in a shared piece from the foundation, make it small, and name it in the report.

## Not in scope

The map screen. "Compare shapes" and the walkthrough. New data in the release: if something you want is not in the release, show what is there and name the gap in the report.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0, with your ports set. The full-edition browser checks pass too (`corepack pnpm e2e:full`).
2. **Pictures** under `docs/build/visuals/protein-page-design/`, beside the matching "before" pictures:
   - the top of the p53 (P04637), BRCA1 (P38398) and titin (Q8WZ42) pages;
   - at 1440×900 and 375×812, in both themes;
   - plus the residue readout, a selected feature on the track, and the provenance section open.
3. **Above the fold:** a browser test finds the function sentence and the structure inside the first screen at 1440×900 and at 375×812.
4. **Lighthouse** scores for the p53 and titin pages in a production build: performance at least 90, accessibility at least 95. Give the command and the scores.
5. **Every figure opens its source:** a test walks the page's figures and checks that each links to its source.
6. **Edition links and previews:** an edition link from before this step opens the same record, and the link preview is unchanged (existing tests pass).
7. **Citations:** a test finds each PubMed id in p53's function text as a working link, and the text otherwise identical to the release's.
8. **No graphics:** the page reads with WebGL unavailable (an existing or new test).
9. **At least six mutations**, each seen to fail a test and then restored.
10. The tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Look at your own pages at both sizes and in both themes as you go. Work on your own branch in your own worktree. Commit there, never rewrite a commit, and do not push; the lead verifies, merges into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`:
1. the locator map;
2. the compact piece navigator for multi-piece proteins (keep a working way to choose a piece);
3. the residue readout on the sequence track (keep it on the structure).

Do not cut the above-the-fold layout, the provenance section, citations, Lighthouse, accessibility or the budgets.

## Report

Write `docs/build/reports/protein-page-design.md` in the format of the earlier reports, with a section on what was learned. Commit it and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
