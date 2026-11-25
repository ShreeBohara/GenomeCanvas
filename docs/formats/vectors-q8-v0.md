# Compact vectors format, version 0

One short vector per protein, for finding a protein's nearest neighbours in the
browser by cosine similarity. Each vector is UniProt's 1,024-value ProtT5
embedding multiplied by a pinned projection to 256 values, then scaled so its
largest magnitude is 127 and rounded to one signed byte per value.

Written by `encode_vectors` in `forge/src/forge/atlas/vectors.py`. Media type in
the manifest: `"format": "vectors-q8/0"`. File extension: `.bin`.

## Layout

Every multi-byte value is **little-endian**. With `n` rows of `d` values, and
`m` = ⌈n / 8⌉ rounded up to a multiple of 4:

| Offset | Size | Type | Field | Value |
|---|---|---|---|---|
| 0 | 4 | bytes | magic | ASCII `GCVQ` (`47 43 56 51`) |
| 4 | 2 | uint16 | format version | `0` |
| 6 | 2 | uint16 | header length in bytes | `16` |
| 8 | 4 | uint32 | row count `n` | equals the manifest's `row_count` |
| 12 | 2 | uint16 | values per vector `d` | `256` in current releases |
| 14 | 2 | uint16 | reserved | `0` |
| 16 | m | bits | presence | bit `i % 8` of byte `⌊i / 8⌋`, least significant first, is 1 when row `i` has a vector; padding bits and bytes are 0 |
| 16 + m | n × d | int8 | values | row after row |

The file is exactly `16 + m + n × d` bytes. Row `i` is row `i` of every other
per-protein file in the release (order by accession).

## Rules a reader enforces

- The magic is `GCVQ`, the version `0`, the header length `16`, the reserved field `0`.
- The length is exactly `16 + m + n × d`.
- `n` equals the manifest's `row_count`.
- A row whose presence bit is 0 is all zeros, and is **skipped**: never compared,
  never returned as a neighbour. A row whose bit is 1 is not all zeros.
- The rows without a vector are exactly the rows the unplaced list names.
- Values are signed: byte `0x81` is −127. The value −128 does not occur.

## How to compare two vectors

Cosine similarity: the dot product divided by the product of the two lengths,
computed in integers or floats. The scale of each row is not stored because
cosine similarity does not depend on it. A row's length can be computed once and
kept.

## What it costs, measured

On the 20,324 embedded proteins of UniProt 2026_04, of each protein's ten nearest
neighbours by exact cosine similarity on the original 1,024 values:

| Vector | Share of ten nearest kept |
|---|---|
| 256 projected values, full precision | 0.9258 |
| **256 projected values, one byte each (this format)** | **0.9233** |
| 192 values, one byte each | 0.8974 |
| 384 values, one byte each | 0.9519 |
| 256 values from ordinary (centred) PCA | 0.8385 |
| all 1,024 values, one byte each | 0.9951 |

The release manifest carries these numbers and the projection's provenance. 256
is the smallest size tried whose one-byte recall is at least 0.9.

## Worked example

Three rows of four values: row 0 is (1, −2, 3, 127); row 1 has no vector; row 2
is (−127, 0, 0, 5).

```
offset  bytes                      meaning
0       47 43 56 51                magic "GCVQ"
4       00 00                      version 0
6       10 00                      header length 16
8       03 00 00 00                n = 3
12      04 00                      d = 4
14      00 00                      reserved
16      05 00 00 00                presence: rows 0 and 2 (bits 0 and 2), padded to 4 bytes
20      01 fe 03 7f                row 0: 1, -2, 3, 127
24      00 00 00 00                row 1: absent, zeros
28      81 00 00 05                row 2: -127, 0, 0, 5
```

As one hex string:

```
474356510000100003000000040000000500000001fe037f0000000081000005
```

## Changes

A new version gets a new number and a new document.
