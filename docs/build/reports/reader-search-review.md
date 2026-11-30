STATUS: DONE
Exit criteria: 3 of 3 review checks completed.

# Independent search review

Reviewed `a17058f` in a fresh, single-branch `v2` clone. The three checks covered source and ranking, selection and visibility, and regression coverage.

## Source and ranking

Python parsed the local Swiss-Prot 2026_04 sample XML and computed SHA-256 `f9442fc721d268fd8c7cf63af94b3d58c81fa13fca03e7301dd1942c05927748`, matching the download lock. The sole entry with primary accession `P04637` has primary gene `TP53` and gene synonym `P53`.

A Node probe ran the previous and proposed search modules against the existing release indexes. In the full 20,429-row release, `p53` returned 18 results both times. The previous order began `O14683/P04637/Q13625/Q8IXH6`. The proposed order began `P04637/O14683/Q13625/Q8IXH6`, with all 17 other results in the same relative order. In the 200-row sample, both began `P04637/Q12888` and returned two results. `TP53I11`, `TP53`, `P04637`, and `titin` returned identical rankings before and after in both indexes.

Synthetic records verified an exact primary symbol first, an exact recommended name second, a verified alias third, and the inducible protein fourth. The verified gene/accession pair still qualified with a missing recommended name. A missing or mismatched gene or accession did not qualify. An accession-only record remained searchable by accession. Empty and combining-mark-only inputs returned zero rows, and partial prefix results retained their original precedence.

## Interaction and findings

Headless Chromium served the prebuilt worker client and existing full release through mocked HTTP responses to localhost. Desktop hover over `O14683` followed by Enter selected `P04637`. ArrowDown then Enter selected `O14683`. On the emulated 375 × 812 phone, tapping `O14683` while `P04637` was the keyboard target selected `O14683`. Escape then Enter left that focus intact. An actual release record with no gene symbol displayed its accession once in the identity line.

- **The active identity can scroll out of view on a short visual viewport.** In the phone setup, search for `a`, simulate a shrunken visual viewport, then move the active option down. At 225 px visual height, the active row fit. At 160 px, the list spanned y=90.8–148.0 while the active ANKRD20A5P symbol/accession line spanned y=57.8–78.8, entirely above it. At 145 px a second active row showed the same failure. The popup aligns the bottom when a row exceeds its visible height. Aligning the top in that case would keep the symbol and accession visible.
- **A composition Enter may open a result before input is committed.** A synthetic Chromium `keydown` with `key: "Enter"` and `isComposing: true` moved focus from `O14683` to `P04637` and cleared the query. The baseline source also lacks a composition guard. Handling composition before the search key commands would let the input method consume the key. This probe used synthetic event dispatch.

## Regression coverage

The new full regression explicitly presses Enter after confirming the competing `O14683` row exists. It checks both the focus URL and the TP53 evidence heading. Its subsequent exact-symbol, exact-accession and titin cases also press Enter and check the resulting URL.

The two new sample desktop cases exercise hover, arrow keys and Escape. The phone cases exercise selected-option visibility, 225 px visual height, both themes and a tap that opens TTN. Those new sample cases do not press Enter. Existing sample command cases do press Enter and assert the focus URL. The short-viewport geometry and composition cases fall outside current browser assertions. The combined suites and visual gate are the lead's checks.
