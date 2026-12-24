STATUS: DONE
3 of 3 exit criteria passed.

The record pairs the curated name, gene symbol, accession and canonical sequence length with the predicted map coordinates or the release’s exact reason for a missing position. “Link to this edition” exposes the verified record address. “Find in current atlas” follows the accession into the current catalogue. The evidence section names the zero-based protein row, release files, SHA-256 checksums and source versions. The live UniProt entry has its own link.

GenomeCanvas counts every sequence in the edition and includes the selected protein among those of equal length. In the 200-protein sample, the three p53 counts were 92 shorter, 2 the same length and 106 longer. Readers can follow the protein index link to reproduce the comparison.

- The two focused Vitest tests passed. Changing the shorter-than comparison to include equal lengths made both fail. Restoring it returned both to green. Web typechecking and Biome lint passed.
- A local Chromium component preview loaded the real sample through the verified reader. Across four records at 375 × 812 and 1440 × 900 in both themes, length counts matched a separate count of the index and all 16 pages fit horizontally. The records included p53, unplaced titin, PTEN’s long name and A1L4Q6’s missing gene symbol. The legacy-mirror manifest link returned the exact bytes matching the pinned SHA-256.
- I inspected the four p53 screenshots. Each theme and viewport passed axe with zero violations. The heading received focus and Tab reached the current UniProt entry. Print emulation retained the source link and removed atlas navigation.
- These checks exercised the reading component. The routing and independent review orders cover integrated navigation and both release profiles.

Local implementation commits on v2 are `62008c7`, `2e398c7` and `db7c264`.
