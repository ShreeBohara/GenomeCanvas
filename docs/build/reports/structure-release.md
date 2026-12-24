STATUS: DONE
3 of 3 exit criteria passed locally. The lead records the integrated cross-platform comparison.

## Sequence, coverage and residue evidence

The sample has 176 single-model proteins, 12 with independent fragments and 12 without a model. Its 644 models cover 762,851 residue observations, counting overlapping fragments separately. The archive contributes 643 models. The separately pinned I3L3L1 prediction contributes one. All 188 modelled proteins match the complete current sequence.

Each model carries its original sequence and window. The Forge checks every overlap, reconstructs the original letters and verifies the full source CRC64 before comparison. The table stores complete-protein and piece-specific sequence edits from the source to the current UniProt record, including old and new letters and their positions. An archive absence with a UniProt cross-reference has its own reason. The per-residue table retains scores and secondary assignments in source order. Unassigned residues are included in other. The [format description](../../formats/backbones-1.md) documents the coordinates, thresholds, geometry calculations and sequence comparisons.

The sample has 183 consecutive C-alpha steps outside the 2.8–4.5 Å inspection interval. All exceed its upper end. The longest is 6.158 Å between residues 6,194 and 6,195 in Q8NF91 fragment 26. Reading the original snapshot gives source C-alpha positions (−93.785, −105.240, 131.250) and (−90.490, −101.951, 127.220) Å, confidence 7.03 and 16.48, both in the other/unassigned secondary class. The release preserves both positions.

## Binary and scientific verification

Two independent offline sample builds from empty caches wrote identical bytes for all eight atlas files and 26 table-release files, including both manifests. Each passed 59 checks. They took 2.6 and 2.8 seconds and peaked at 341 and 350 MB. The final 15 targeted tests passed in 4.93 seconds, including a different sample selection, coverage summaries, the shared vector and the original-input comparison. The comparison separately decoded every signed coordinate and score in every sample range, including all titin fragments, and compared them with the verified archive and supplemental snapshots. It also checked source windows, secondary counts, and total bytes. Ruff passed and strict mypy reported no issues in 88 source files at that point.

The atlas manifest includes the source ID, model count and numbers of single, fragmented and missing proteins. The map provenance includes only its projection and layout. Tests exercise full-length prefix truncation and extension, internal insertion and deletion, substitution, an unchanged piece in a changed protein, missing coverage, duplicated or swapped fragments, inconsistent overlap, incomplete final coverage, independent coordinates, threshold equalities, source-mean disagreement, coincident atoms, per-residue table corruption, shard alignment, obsolete-file cleanup and a same-length change to packed bytes. Changing the writer to big-endian coordinates in memory made the worked-vector test fail on the exact byte comparison; its normal little-endian run passed. Boundaries and worked bytes are shared with the TypeScript reader.

The final macOS sample structure SHA-256 inventory follows. Edition manifest hashes also include the fingerprint of all Forge source modules, so the lead records these after integration.

```text
d1762720a2ca81e4c742f45c2f9d1670b51145fd118ecd0b6faaad7750b08bde  backbones.d1762720a2ca81e4.bin
bea641a9dee56b5825714cd503ebf1a55a4eba71668f95c8a82fc20e2473fe48  structure-0.bea641a9dee56b58.json
```

## Full edition

The local production command read the pinned archive and supplements and wrote all 20,429 coverage rows. It found 20,169 proteins with a single model, 214 with fragments and 46 missing. Of the 98 archive absences with a UniProt link, 95 supplied a separately pinned source and three remain unavailable. The other 43 missing proteins have neither an archive model nor a UniProt link. The 23,409 model rows contain 15,032,311 residue observations. Four confidence bands contain 4,944,872 / 4,252,739 / 1,523,699 / 4,311,001 observations. Helix, strand and other contain 4,878,073 / 2,105,635 / 8,048,603.

The whole source sequence matches 20,341 current sequences. The remaining 42 predictions describe an older sequence. Of those, 21 current sequences are shorter, 15 longer, and six the same length. The deterministic edit descriptions contain 42 insertion blocks, 31 deletion blocks, 14 substitution blocks and ten unequal-length replacements. P24928 changes from A to T at residue 1,835 with both sequences 1,970 residues long. A6NDL7 loses 57 residues after its initial methionine, from 271 to 214. All 95 supplemental proteins match.

Of 15,008,902 consecutive C-alpha steps, 1,057 in 263 models were outside the inspection interval. Extraction from the original archived mmCIF confirms both extremes. The shortest is 1.339 Å at P0DPF2 F17 residues 4,018–4,019, with pLDDT 27.70 and 41.09. The longest is 6.518 Å at P46939 F4 residues 681–682, with pLDDT 7.58 and 8.53. Both steps have other/unassigned secondary structure at both ends. All models with at least three steps have a step inside the inspection interval.

The ordinary full command finished in 663.7 seconds on the loaded host, peak process memory 1,168 MB, and 188.1 seconds in the structures stage. It completed 58 checks with zero failures on the earlier candidate. The final additional integrity check was run separately against these retained full tables and returned zero inconsistent models, residue arrays or records. That full command preceded the final wording and atlas manifest summary. The lead received the inventory regenerated with the final writer and missing-row sentences. The 210,452,354-byte pack has SHA-256 `c08050d9d7691843c0cf43172c56dff8f48c19378b3015d371507ca9362c3838`. The SHA-256 of the name-sorted inventory for 80 shards and the pack, in standard two-space checksum format with LF endings, is `9f9c1b40bf95cc4cfd560881d7e68f7567b50fd870244709b776ab4f0e22b01b`.

The current work order places the selected protein's original model ranges in the atlas edition. It supersedes the older order's separate release, stitched whole-protein glyph and reduced traces. The new writer retains original frames. The lead owns Linux comparison and the page review.
