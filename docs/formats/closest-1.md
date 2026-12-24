# The ten closest proteins, version 1

For each protein, the ten others whose whole sequence summaries are most like
its own. The map is flat and keeps only about half of them nearby: for p53 it
keeps three, and TP73, the second closest, is the 125th dot away.

Written by `forge/src/forge/atlas/closest.py`, read by
`packages/query/src/closest.ts`. The values are **predicted**: they compare
ProtT5 vectors, which a model computed from the sequences. A high similarity
often means a shared origin or fold and does not show either.

Two files, so that a reader can fetch one protein's list:

| Key in `files` | Format | Holds |
|---|---|---|
| `closest` | `closest-directory/1` | the layout and the SHA-256 of each block of the pack |
| `closest-pack` | `closest-pack/1` | one record of 60 bytes per row of the release |

## The directory

```json
{"format": "closest-directory/1", "kind": "predicted", "count": 10,
 "rows_per_block": 256, "similarity_scale": 10000,
 "method": "Cosine similarity of UniProt's ProtT5 vectors, …",
 "blocks": ["<sha256 of rows 0 to 255>", "<sha256 of rows 256 to 511>", …]}
```

## The pack

Little-endian, no header. The record of row *r* starts at byte 60 × *r*.

| Offset in record | Type | Value |
|---|---|---|
| 0 | 10 × uint32 | the close proteins' rows in this release, the most similar first |
| 40 | 10 × int16 | their cosine similarities in ten-thousandths, in the same order |

A place without a protein is `0xFFFFFFFF` with similarity 0. A protein without
a vector (see `unplaced`) has ten such places. An edition with fewer than eleven
proteins that have vectors has shorter lists, with the empty places last.

## Reading one protein

Fetch and check the directory, 6 KB for the full edition. Then ask for the block
that holds the row, `Range: bytes=(b × 15360)-…` with *b* = ⌊*r* / 256⌋, which is
15,360 bytes or fewer for the last block, check it against `blocks[b]`, and
decode the record. An edition whose manifest has neither key was published
before the file was.

## How it is computed

Cosine similarity of the 1,024 half-precision values UniProt publishes for each
protein, against every other protein that has them. Single-precision products
only propose candidates, with a margin wider than their largest error. The order
and the similarity then come from whole-number arithmetic, so every processor
gives the same bytes. Equal similarities go by accession.

In the sample edition the ten come from the sample's own proteins, so they are
not the ten closest in the proteome.

## Rules a reader enforces

- `count`, `rows_per_block` and `similarity_scale` are as above, there is one
  digest per block, and the pack is 60 bytes times the number of rows.
- A list names rows of the release, no row twice and never its own, with
  similarities from −1 to 1 that do not increase. Empty places come last.
