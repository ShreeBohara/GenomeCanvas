# Predicted protein backbones

A release/1 atlas can carry AlphaFold DB models in their original, independent coordinate frames. An older edition can omit structure files. A reader can establish a protein's absence only from a verified row with status `missing`. The model coordinates, local confidence, secondary structure and their summaries are predicted. The source and current UniProt sequences are curated.

## Selecting a model

Find the accession's row in the edition's verified proteins index. For zero-based row *r*, read the manifest descriptor `files["structure-" + floor(r / 256)]` and verify its byte length and full SHA-256. The JSON has format `structure-index/1`, a `first_row` divisible by 256, and at most 256 consecutive rows. Check that the selected row exists and names the requested accession. Each row has a status, a reason and a numerically ordered array of models. A missing row explains why, with no models. A single model has fragment number one. A fragmented protein has separate models numbered from one. Their overlapping sequences share source residue numbers. Each coordinate frame is independent.

The model's `start` and `end` are one-based, inclusive source residue numbers. The index includes its source sequence version date, archive or supplemental origin, comparison against this edition's UniProt sequence, mean pLDDT, residue counts, byte offset, byte length and full SHA-256. The manifest’s structures section identifies the predicted source, counts proteins by status and reports the total model count. The manifest names the source version, licence, attribution and checksummed source input. The science table release additionally gives every supplemental URL and checksum in its derived input provenance.

## Fetching and decoding the selected bytes

Use the `files.backbones` descriptor (format `backbones/1`) in this same edition. A model of *n* residues occupies exactly 14 × *n* uncompressed bytes. The first record starts at its offset and the last byte is at offset + bytes − 1. All the model ranges are contiguous in accession and fragment order. The pack has no header, padding or missing-row sentinels. Read the selected HTTP range, verify status 206 and the inclusive Content-Range against the descriptor's total pack size, verify its actual byte length and SHA-256, then decode. The manifest also authenticates the entire pack for a full download.

| Offset in residue | Type, little endian | Value |
|---|---|---|
| 0 | signed int32 | C-alpha x in thousandths of an ångström |
| 4 | signed int32 | C-alpha y in the same units |
| 8 | signed int32 | C-alpha z in the same units |
| 12 | unsigned int16 | local pLDDT in hundredths, 0 through 10,000 |

The worked example has two residues. The first has position (1.250, −2.500, 0.375) Å and pLDDT 90.00. The second has position (−1.200, 0.470, −1.000) Å and pLDDT 50.12. Its 28 bytes in hex are `e20400003cf6ffff77010000282350fbffffd601000018fcffff9413`. The shared [test vector](../../packages/protocol/vectors/backbones-1.json) includes its SHA-256.

## Comparing predictions and sequences

The Forge checks the window length, fragment numbers, source identity, sequence version date and every overlapping amino acid. It reassembles the letters to verify the whole-source CRC64 declared in each ModelCIF. For fragmented archive models, consecutive starts advance by 200 residues and all but the last cover 1,400 residues. Only the letters are joined. The original frames and confidence values for shared residues remain separate.

For a single model the comparison covers both complete sequences, including any extra N- or C-terminal residues. For fragments it compares directly to the same-numbered interval in the current sequence. These positions refer to the original protein and can shift following an insertion or deletion. A matching fragment of an otherwise changed source protein says so. The coverage table also compares the two whole sequences. Both tables record lengths or endpoints and edit descriptions. Each edit records zero-based offsets just before the differing letters in the source and the current protein, both differing strings, and insertion, deletion, substitution or replacement from source to current. An empty string represents a boundary. The Forge removes common ends and finds matching contiguous subsequences in the remainder, with no frequency-based exclusions. Repeats can admit several equivalent placements for an edit.

## Residue evidence and checks

The [data dictionary](../data/dictionary.md#structure_coverage) describes the coverage, model and aligned residue tables. The latter has one element per residue in each model, indexed from the model's first source residue. The index's confidence counts are ordered very high (>90), confident (70 through 90), low (50 to below 70), very low (below 50). Mean confidence is the sum of integer hundredths divided by 100 times the residue count. The mean of scores printed by ModelCIF and the separately printed global mean can differ by up to one hundredth after both have been rounded. [AlphaFold DB confidence guidance](https://alphafold.ebi.ac.uk/faq)

The ModelCIF secondary structure assignments from DSSP are reduced to helix (right-handed alpha, 3₁₀ or pi), strand (STRN) and other, in that order. Other includes turns, bends, polyproline helices and residues with no assignment. Unknown types stop the reader. Bounds on confidence, atom count, position identity, record lengths, digests and agreement between model summaries and residue arrays are checked before a release is written.

Model rows include radius of gyration, extreme squared consecutive C-alpha distances and every source position starting a step outside 2.8–4.5 Å. This interval flags steps for inspection. Isolated nonzero outliers retain their source coordinates. A model with three or more steps all outside the interval stops the build for inspection. Exact integer squared distances avoid a hardware-dependent geometry reduction. Radius uses equal-weight C-alpha positions about their centroid and is rounded to the nearest thousandth of an ångström, halves upward.
