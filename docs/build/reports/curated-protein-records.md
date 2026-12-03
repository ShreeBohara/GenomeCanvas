STATUS: DONE
3 of 3 exit criteria passed in the worker’s sample checks.

1. Forge emits a checked directory and gzip members addressed by protein accession and release row. The sample has 200 records, 605 comments, 487 structured locations, 297 disease records, 2,779 keywords and 19,805 sequence features. All selected rows matched their pinned Parquet counterparts, including nested evidence. Thirty-six proteins have no function statement and 118 have no disease record. The sample directory is 1,798 bytes, the index prefix 19,124 bytes and the pack 767,576 bytes. Individual compressed responses had a median of 1,877 bytes (upper middle record) and a maximum of 32,606 bytes (p53). The lead independently recompressed all 200 records with Ubuntu zlib 1.3 and reported byte-for-byte matches against the Mac sample. [Format and bounds](../../formats/curated-records-1.md)
2. The page leads with the first function sentence and opens the full source wording with its original in-text citations. Each main section links to the exact archived UniProt entry version. The worker fetched the BRCA1 link and read accession P38398, entry version 286 and 1,863 amino acids in the returned record. The lead independently checked the p53 link and found entry version 316. Per-annotation evidence includes the ECO label and its source reference where recorded. The structure viewer marks only exact canonical positions wholly inside the selected sequence-matching fragment. A mismatch explains the numbering limitation. Without annotations the core record and structure stay readable. The grouped location table retains combined evidence for each group. [Archived BRCA1 entry](https://rest.uniprot.org/unisave/P38398?format=txt&versions=286)
3. The focused Forge round-trip test passed. Temporarily omitting ligand names made the same test fail, and restoring them returned it to green. Mypy reported no issues in the two checked files. Ruff passed. The focused query and backbone suites passed 26 tests. The web typecheck and build passed. All 200 sample records decoded through the TypeScript parser. Six focused Chromium checks passed against the local Worker, covering source text and evidence, a delayed read, a flipped byte in a range, missing annotations, a pinned earlier manifest, exact feature pixels, titin fragment boundaries and an explicitly older model sequence. The browser suite has the same coverage entry point for the full profile. The lead owns the full rebuild, full-profile run and release inventory.

The worker viewed p53 at 1440 × 900 and 375 × 812 in light and dark themes. The first view exposed a long inline list of PubMed IDs. After moving that reference list into the complete statement, the phone capture showed the function, all four annotation sections and the start of the structure. Both sizes fit horizontally in both themes.

For a paired capture, serve the same protein and atlas profile from an earlier and a revised local preview in separate checkouts. From the revised checkout’s `apps/web`, run the following once per preview, supplying its port and a separate output folder. The script waits for the record and model, scrolls the first biological section beneath the identity to the top, captures both viewports and themes, and checks horizontal fit.

```sh
node scripts/capture-curated-record.mjs http://127.0.0.1:4173/p/P04637 ../../build/curated-visuals/before
node scripts/capture-curated-record.mjs http://127.0.0.1:4174/p/P04637 ../../build/curated-visuals/after
```

No plan conflict. The source tables and release pins stayed with the integration lead.

## Correction after lead review

The original renderer treated a pair of disulfide or cross-link positions as a sequence span. UniProt defines those positions as the participating residues. The corrected page writes “43 and 109” for the sample disulfide in A0A075B6H7. Its predicted backbone has a separate magenta ring at each alpha carbon. A cross-link with one position in the canonical sequence receives one ring. The record preserves its source description of the partner. [UniProt disulfide annotation](https://www.uniprot.org/help/disulfid) · [UniProt sequence feature definitions](https://www.uniprot.org/help/sequence_annotation)

| Edition and feature | Distinct-endpoint annotations | Eligible for two rings | Eligible model-fragment appearances |
|---|---:|---:|---:|
| Sample disulfides | 440 | 440 | 1,295 |
| Sample cross-links | 0 | 0 | 0 |
| Full disulfides | 18,394 | 18,362 | 28,449 |
| Full cross-links | 28 | 20 | 20 |

The worker counted the pinned feature rows, then joined the pinned model intervals by accession, canonical sequence, matching sequence, exact positions and containment of both endpoints. Overlapping fragments can depict the same annotation separately. Of the 40 ineligible full-edition rows, 13 lack a model, 20 have different source numbering, six refer to an isoform and one has an uncertain endpoint.

Each eligible feature in the list has a **Show on predicted structure** button. It marks the same source ordinal and focuses the structure heading. It uses the selected fragment when compatible, otherwise the first fully compatible fragment. The core record receives a browser paint opportunity before optional annotation or model metadata requests. Cancelling the page before either animation frame cancels the scheduled read.

Web type checking and the production build passed. The paint scheduling unit test passed. All 16 sample annotation and structure browser tests passed at the corrected commit. A seventeenth local capture check exercised the same disulfide at both viewport sizes and themes, and the worker inspected all four images. Browser instrumentation saw two separate ring strokes at the disulfide, one at the interchain O60716 cross-link and no connecting lines for either. The titin test selected a feature in the first fragment directly from the list while viewing the second. The historical sequence test found zero model-location buttons for incompatible features.
