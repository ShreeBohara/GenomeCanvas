# Work order: readable region names

**Phase 4, the interface.** The map's 135 neighbourhoods are named by a statistical rule: each group takes its most significant enriched annotation that at least a fifth of its members carry (`forge/src/forge/atlas/stage.py`, `release.py`). The rule is honest, but the names read like database output. This step gives the map names that people can read while keeping the evidence behind every name. A separate step redraws the map screen and will place these names; this step produces the names and their data.

## Goal

A newcomer looking at the whole map can say what three regions are without opening anything, and a biologist who asks "why is it called that?" gets the exact annotations and numbers behind the name. Today, of 135 groups in the full edition, 8 have no name and only 106 names are distinct. "Signal" appears five times, "Transmembrane helix" four times and "Coiled coil" three. Vocabularies and capitalisation are mixed ("krueppel C2H2-type zinc-finger protein family", "cytosol", "S-adenosyl-L-methionine"), and the longest name is "DNA-binding transcription factor activity, RNA polymerase II-specific".

## Read first

1. `AGENTS.md`, especially data honesty, determinism, "words on screen are about biology" and "every value carries its kind".
2. `PROJECT.md`, sections 1 to 3 and 6.
3. In `Documents/genomecanvas-2.0-plan.md`: sections 3.6 and 4.10.
4. Decision records 12 (pinned derived artifacts) and 15 (retain and read the cited edition). `docs/formats/atlas-release-v1.md`. `docs/data/` on how to read the map.
5. The code that makes and reads groups: `forge/src/forge/atlas/` (`stage.py`, `release.py`, `tables.py`), `packages/query/src/groups.ts`, and where the app shows a name (`apps/web/src/atlas-view.tsx`, `focused.tsx`, `groups-table.tsx`). Read them, but do not change the app's layout; see "Not in scope".

## Decisions already taken

- **The map does not move.** Positions and group membership are pinned derived artifacts (decision 12). This step changes names and adds data about names, nothing else.
- **Names come from curated vocabularies** (UniProt keywords, GO terms, protein families) through enrichment, as now. No language model writes or chooses a name.
- **Older editions keep working.** The app reads earlier releases for retained links (decision 15). A new groups format gets a new version; the reader keeps reading the old one.
- **Builds stay byte-identical** across macOS and Linux for identical inputs.

## What is open, for you to decide with evidence

- **The naming rule.** For example: which terms are too generic to name a region (Phosphoprotein, Acetylation, Signal, Coiled coil, Transmembrane helix and so on), whether to prefer family and function terms over structural or modification keywords, how to keep two groups from sharing a name, and how to normalise capitalisation without changing meaning. Show the before and after names for every group in the report.
- **Wording.** If you decide that some vocabulary names must be reworded to be readable, keep a small committed table from source term identifier to wording, each row with its reason. A reworded name is GenomeCanvas's wording of a curated term, so the data must say so, and the screen must be able to show the source term beside it. List every reworded row in the report for the biologist's review (`PROJECT.md` section 9).
- **A coarser level.** Whether the whole-map view needs a dozen or so larger regions, above the 135 groups, to be readable. If so, derive them deterministically from the existing groups (for example from their positions and shared annotations), name them by the same rule, and record how. Decide by looking: render the candidate names on the real map (a throwaway script is fine) at 1440×900 and 375×812, and include the pictures in the report.
- **Unnamed groups.** Whether a group with no passing term should stay unnamed (honest) or take a weaker, clearly qualified name.

## What to build

A. The naming rule in the Forge, with unit tests that pin its behaviour on small hand-made cases, including ties, duplicates, generic terms and a group with no passing term.

B. A new version of the groups data in the release, documented in `docs/formats/`. For each name: the text to show, whether it is the source term verbatim or GenomeCanvas's wording, the source term or terms with their identifiers, counts, fold enrichment and q-value, and the level (group or region) if you add regions. Update the data dictionary (`python -m forge dictionary`).

C. The reader in `packages/query`: read the new version and the old one, with tests for both, and expose what the app needs to show a name with its evidence. The existing `Group.label` must carry the new display name so that today's screens pick it up without layout changes.

D. Both editions rebuilt (sample offline; full from the existing caches), the byte inventories re-recorded with `tools/check_release_bytes.py ... --record` after review, and every check passing.

Never: change a position or a group membership; name a region with a term that fewer than the rule's minimum share of members carry without saying so on screen; drop the source term from the data; make the build depend on the network.

## Constraints

- Data: a worktree starts without the ignored `build/` folder. Clone the main checkout's with `cp -cR <main checkout>/build <your worktree>/build` (an APFS clone: instant, and it takes no extra space until a file changes). Never write into the main checkout or its `build/` folder.
- Ports: set the `GC_DEV_PORT` and `GC_PREVIEW_PORT` your starting prompt gives you, for every dev server, preview and browser-test run (`docs/commands.md`).
- No new runtime dependency without a one-line reason in the commit message.

## Not in scope

The map screen's layout, label placement, typography and zoom behaviour (the map screen step does them, using your data). Colour classes. The walkthrough. The engine.

## Done when

Give the command and the last lines of its output for each.

1. In your worktree: `corepack pnpm check:all` exit 0, with your ports set.
2. A table in the report of all 135 full-edition groups: old name, new name, source term or terms, share of members, q-value, and whether the name is verbatim or reworded. The same for regions, if you add them.
3. In the full edition, no two groups (or regions) at the same level show the same name, and no shown name is one of the generic terms your rule excludes. A test enforces both on the built release.
4. The reader reads both the new and the previous groups version, shown by tests on both, and the app still opens an older edition's link (an existing retained-edition browser test passes).
5. Pictures of the candidate names on the real full map at 1440×900 and 375×812, light theme, committed under `docs/build/visuals/region-names/`.
6. Both editions rebuilt, inventories re-recorded, `python3 tools/check_release_bytes.py sample` and `... full` pass.
7. At least five mutations, each seen to fail a test and then restored, including: a generic term allowed back in, a duplicate name allowed, the source term dropped from the data, the old groups version refused by the reader, and the minimum share ignored.
8. The tree is clean and the commits are small.

## How to work

Decide and document; do not stop to ask. Where the data disagrees with this order, the data wins: say what you found. Work on your own branch in your own worktree. Commit there and do not push; the lead verifies your work, merges it into `v2` and pushes.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: the coarser level, then the rewording table. Do not cut the evidence behind each name, the reader's compatibility with older editions or the tests.

## Report

Write `docs/build/reports/region-names.md` in the format of the earlier reports, with a section on what was learned, commit it, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
