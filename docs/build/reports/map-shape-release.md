STATUS: DONE
3 of 3 exit criteria passed.

1. The shape directory includes exactly the placed proteins with a verified single AlphaFold model. Independent joins of the published map positions and structure coverage matched every row in both editions. The Forge preserves endpoints and source order, uniformly quantizes the deposited axes and selects residues by exact rational distance to a finite 3D chord. See the [format and binary example](../../formats/map-shapes-1.md).

| Edition | Eligible rows | Tiles | Directory bytes | Pack bytes | Median range bytes at 32 / 64 vertices | Largest range at 32 / 64 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sample | 176 | 4 | 1,884 | 51,853 | 4,400 / 8,600 | 4,400 / 8,624 |
| Full | 20,075 | 512 | 210,860 | 5,932,051 | 3,900 / 7,644 | 4,000 / 7,840 |

The directory and individual ranges transfer at their raw sizes before HTTP overhead. For comparison, gzip of the entire full directory and pack took 135,837 and 4,807,565 bytes respectively. The spike's paired 131-chain comparison favoured adaptive selection over uniform residue spacing at both levels. An independent check matched vertices in the production pack to the source trace and measured distance from the original projected coordinates to their corresponding retained chords at 32 pixels. It used the first 128 eligible accessions ordered by SHA-256 of the accession, plus TP53, RELA and RELB. At 32 vertices, median / p95 / worst per-chain maximum deviation was 2.59 / 7.05 / 13.64 pixels. At 64 vertices it was 1.38 / 4.24 / 6.70 pixels. The three named chains' maxima at 64 were 1.38, 1.91 and 1.60 pixels.

2. The lazy query entry point authenticated all 1,024 full tile ranges and all eight sample ranges against local bytes served by a fetch fixture. It decoded 642,015 and 1,281,802 full-edition vertices across the two levels. Directory reads required only the manifest and verified map positions. The shared range reader cancels a full-pack response and checks the exact extent, byte count and digest. The sample and full directory digests begin `8c12fbb9dfc3b0b2` and `4a4233b81bf26fff`. Their pack digests begin `ccb2ab298d098703` and `2338a4eec6efe7c3`.

3. Query typecheck and build passed. Query tests printed `121 passed`. Ruff passed, mypy reported no issues in 91 files, and the Forge format and sample assembly tests printed `15 passed`. Changing the reducer's tie rule from earliest to latest made the straight-chain test fail at its second vertex. Restoring the rule made it pass. Tests also reject a mismatched model count, changed source bytes, misplaced and repeated ownership, malformed directory and geometry bytes, incorrect ranges and wrong digests. The lead owns integrated rendering and platform verification.

Implementation commits are `91cba7b`, `7925ea3` and `e485a5a`.
