STATUS: DONE
Exit criteria: 3 of 3 passed.

# Finding the protein named in a walkthrough

Code commit `7dd6ee5` on a separate `v2` clone.

## Ranking and source

`forge/snapshots/uniprot_sprot_human.sample.xml.gz` records primary gene symbol `TP53` and gene synonym `P53` for accession `P04637` in the pinned UniProt 2026_04 sample. The search uses that one exact alias only when both the accession and primary symbol match a record in the active index. Exact accessions, primary symbols and whole recommended names keep their precedence. Partial matches and their deterministic tie order are preserved. The change is in the reader search code. Both release files and Trail pins can continue to use their existing bytes.

| Check | Previous | Patched |
|---|---|---|
| Full atlas, `p53` | 18 matches, O14683 then P04637 first | 18 matches, P04637 then O14683 first |
| Sample atlas, `p53` | 2 matches, P04637 then Q12888 | Same |
| Full atlas, `TP53I11` | O14683 only | Same |
| Both atlases, `TP53`, `P04637`, `titin` | P04637, P04637, Q8WZ42 first, respectively | Same |

The table comes from running the previous and patched TypeScript search modules on the existing sample and full indexes with Node. The focused Vitest regression uses the actual competing protein names. Before the change, it received rows `[0,1,2]` instead of `[1,0,2]` and reported one failure and ten passes. After the change, all 11 tests passed. Additional cases in that run covered exact-symbol precedence and both conditions for the alias identity.

## Search results

Each option puts the symbol and accession together above the recommended name. The keyboard target has an accent rule and tinted background in both themes, with an Enter hint on devices with hover. Moving the mouse over another row leaves the keyboard target in place. The popup scrolls internally as the keyboard target moves, and limits its height to the space in the visual viewport so a phone keyboard can leave room at the bottom. The accent rule and muted metadata on the selected background calculate to 6.26:1 and 5.54:1 in light mode, and 8.26:1 and 6.17:1 in dark mode, using the checked-in colour tokens.

## Browser and visual verification

I copied the existing sample and full releases into the isolated checkout, seeded the Worker’s local buckets, and ran search-only Playwright cases on a loopback preview with one Chromium worker. The sample run passed all five cases in 3.9 s. Both themes passed the desktop hover, keyboard, and Escape checks and the phone visual-viewport, scroll, and tap checks. The existing scroll regression also passed.

The new full atlas regression reproduced the original error with the previous ranking module. Typing `p53` and pressing Enter landed at `?focus=O14683` and failed the expected `?focus=P04637` assertion. With the fixed ranking restored, both targeted full cases passed in 2.9 s, including the `p53`, exact symbol, exact accession and `titin` selections.

I captured and inspected the full `p53` result list at 1440 × 900 and 375 × 812 in both themes. TP53 and TP53I11 were separately identifiable by symbol, accession and name. The selected TP53 row showed the accent rule in all four captures. The desktop showed Enter on that row, and the touch layout kept 16 px on both sides of the list. Phone checks used Chromium touch and viewport emulation.

## Other checks

- `corepack pnpm --filter @genomecanvas/query test src/search.test.ts` produced the red and green results above.
- The query and web `typecheck` commands, targeted `biome check` for the five changed TypeScript sources and tests, and `git diff --check` passed.
