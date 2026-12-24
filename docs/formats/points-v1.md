# Points format, version 1

Version 0 (`points-v0.md`) with one addition: a protein can have **no position**.
Every reviewed human protein has a row, in the release's one row order, and a
protein the similarity map could not place carries NaN in both x and y.

Written by `encode_points_v1` in `forge/src/forge/points.py`. Media type in the
manifest: `"format": "points/1"`. File extension: `.bin`. Version 0 files stay
readable by version 0 readers and are never rewritten.

## Layout

Identical to version 0 except the version field. Every multi-byte value is
**little-endian**. With `n` rows:

| Offset | Size | Type | Field | Value |
|---|---|---|---|---|
| 0 | 4 | bytes | magic | ASCII `GCPT` (`47 43 50 54`) |
| 4 | 2 | uint16 | format version | `1` |
| 6 | 2 | uint16 | header length in bytes | `16` |
| 8 | 4 | uint32 | row count `n` | |
| 12 | 4 | uint32 | reserved | `0` |
| 16 | 4n | float32 × n | x position of each row | finite, or NaN when not placed |
| 16 + 4n | 4n | float32 × n | y position of each row | finite, or NaN when not placed |
| 16 + 8n | n | uint8 × n | category of each row | an index into the manifest's `categories` |

The file is exactly `16 + 9n` bytes.

## Rules a reader enforces

Everything version 0 enforces, except that NaN is allowed under these rules:

- The format version is `1`. A version 0 reader refuses this file because of
  the version, and would refuse it again on the first NaN, so it can never draw
  an unplaced protein at a made-up position.
- **x and y are both NaN or both finite.** One NaN and one number is refused.
- A writer uses one NaN only: `0x7FC00000` (positive, quiet, no payload). A
  reader treats any NaN as "not placed", but a check of a release may insist on
  this bit pattern.
- Infinity is refused, as in version 0.
- The number of rows with NaN equals the length of the release's unplaced list
  (`unplaced/0`), and those rows are exactly the ones it names.
- Every category byte is less than the number of categories, placed or not:
  an unplaced protein still has a colour class, for lists and search results.

## What a renderer does with an unplaced row

Leaves it out of the map. Do not substitute zero, the centre of the map or any
other position. The protein remains in the index, in search and in its
group-less lists, and the unplaced list says why it has no position.

## Worked example

Two rows: row 0 at (1.5, −2.0) in category 0; row 1 not placed, in category 3.

```
offset  bytes                      meaning
0       47 43 50 54                magic "GCPT"
4       01 00                      version 1
6       10 00                      header length 16
8       02 00 00 00                n = 2
12      00 00 00 00                reserved
16      00 00 c0 3f                x[0] = 1.5
20      00 00 c0 7f                x[1] = NaN, not placed
24      00 00 00 c0                y[0] = -2.0
28      00 00 c0 7f                y[1] = NaN, not placed
32      00                         category[0] = 0
33      03                         category[1] = 3
```

As one hex string, which the Python test compares against:

```
474350540100100002000000000000000000c03f0000c07f000000c00000c07f0003
```

## For the TypeScript reader (step 2E)

`decodePoints` in `packages/query` reads version 0 only. To read version 1 it
needs: accept version `1` as well as `0`; for version 1, allow a row whose x and
y are both NaN and reject a row where only one is; keep rejecting infinity;
return, beside the arrays, the count of placed rows or a way to skip NaN rows;
and the manifest parser must accept `points/1`. The renderer must not upload
NaN positions as instances.

## Changes

A new version gets a new number and a new document.
