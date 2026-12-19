# Work order: a walkthrough about biology

**Phase 4, the interface.** This step starts once the map screen, the protein page and the loupe are in `v2`. It is the phase's last build step, and the first to be cut if time runs short.

Today's walkthrough asks "Why does p53 have a map position while titin has none?" It works, and it refuses links whose evidence it cannot verify. But its question is about the data's coverage, not about biology (the review's finding, in `docs/build/visuals/interface-before/README.md`).

## Goal

A newcomer follows a short walkthrough and comes away knowing something true about how human proteins are related, and how far the map can be trusted:

- **A question about biology.** The walkthrough opens with a question a curious student would ask, and its steps answer it on the map.
- **Every claim shows its evidence.** Each step's claim says what kind it is (measured, curated, predicted or generated) and opens the record, release file or source it rests on.
- **It uses the new interface.** Its steps move the map through commands, use the loupe and the named neighbours, and open a protein's page.
- **It says what the map cannot tell.** At least one step shows a limit. Examples: a near neighbour that shares no curated function or domain with the protein, or a protein with no place on the map.
- **A link opens any step,** on another device. An edition whose evidence differs refuses the step rather than show a claim it no longer supports, as today's walkthrough does.

## Read first

1. `AGENTS.md`, especially the product rules.
2. `PROJECT.md`, sections 1 to 3 and 6.
3. In `Documents/genomecanvas-2.0-plan.md`: sections 4.5 (commands and Trails) and 4.10 (kinds of value), and Phase 5. Phase 5's stories come later; this walkthrough is the first of them.
4. Decisions 13, 15 and 18, and `docs/formats/curated-records-1.md`.
5. Today's walkthrough: `apps/web/src/trail.ts` and `trail-reader.tsx`, with the reports `first-trail.md`, `lasting-step-links.md` and `offline-walkthrough.md` in `docs/build/reports/`.
6. Reports: `map-screen.md`, `protein-page-design.md` and `loupe.md`.

## Decisions already taken

- **Claims rest only on what the release carries.** If the story you want needs evidence the release lacks, such as a domain family from InterPro, choose another story or name the gap in the report. Do not add a data source in this step.
- **The narration is GenomeCanvas wording, and says so.** Curated text is quoted exactly, with its source. Nothing in the walkthrough is written by a language model while the app runs.
- **Steps are commands** (decision 13). The camera is the engine's business.
- **Unverifiable evidence is refused,** as today: a step whose evidence does not match the release says so and shows nothing in its place.

## What to build

- **Choose the question** after checking the release. Nothing is decided; here are candidates to test against the evidence:
  - p53's nearest neighbours on the map are NF-κB proteins (RELA, RELB) and NFAT proteins, then IRF and E2F proteins. Which of them share curated keywords, domains or functions with p53, and which do not?
  - The keratins sit on an island of their own. What does their curated record say they have in common?
  - The smell receptors form one of the largest groups. What does that say about how many genes one job can take?
  - Today's titin step may stay as the step that shows a limit, if it fits.
- **Write the steps:** three to six of them, each a command and a claim with its evidence and kind. If it is cheap, keep them as data in the shape of plan 4.5's Trail. Do not build Phase 5's recorder, player or editor.
- **Prepare a biologist's check.** The report lists every claim beside its evidence, so that a reader with a biology background can check the whole walkthrough in ten minutes. The owner arranges that reading.

## Constraints

- **Budgets.** First-load JavaScript stays within 150 KB gzipped. Starting the walkthrough adds no work to the first view.
- **Reduced motion.** Moves between steps jump instead of fly.
- **Ports and data.** Use the ports your starting prompt gives you. Clone the main checkout's ignored build folder with `cp -cR <main checkout>/build ./build`, and never write into the main checkout.

## Not in scope

Phase 5's Trail recorder, player, editor, sharing service and further stories. New data sources. The Guide.

## Done when

Give the command and the last lines of its output for each.

1. `corepack pnpm check:all` exits 0 with your ports set, and so does `corepack pnpm e2e:full`.
2. **Pictures** of every step under `docs/build/visuals/walkthrough/`, at 1440×900 and 375×812 in both themes.
3. **Evidence checks:** for each claim, a test alters the evidence it rests on in a test release, and that step refuses.
4. **Sources:** a test opens the source of every claim from the screen.
5. **Links:** a link to each step opens that step at another screen size.
6. **Keyboard only:** a test goes through every step and back without a pointer.
7. **Accessibility:** no violations in the audits, in both themes, on every step.
8. **The claim table** is in the report: each claim, its kind and its evidence.
9. **At least five mutations,** each seen to fail a test and then restored.
10. The tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Look at your own screens at both sizes and in both themes as you go. Work on your own branch in your own worktree. Commit there, never rewrite a commit, and do not push; the lead verifies, merges into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: first keeping the steps as data, then the number of steps, down to three. Do not cut the evidence checks, the refusals, the links or accessibility.

## Report

Write `docs/build/reports/walkthrough-biology.md` in the format of the earlier reports, with a section on what was learned. Commit it and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
