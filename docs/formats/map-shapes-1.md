# Spatial map shapes, version 1

These files draw small predicted C-alpha traces at the existing map positions. Each trace uses one AlphaFold DB model in its deposited coordinate frame. The atlas edition identifies the source and the checked full-resolution backbone. Only placed proteins with exactly one verified model contribute a shape. Some deposited sequences differ from the current UniProt sequence. The structure page records that difference. Fragmented and missing models contribute no vertices.

The optional release manifest entries `shape-directory` and `shape-pack` use formats `map-shape-directory/1` and `map-shapes/1`. Both are ordinary immutable binary objects. Historical manifests without either entry support points only. A malformed or incomplete pair fails only the shape read. The reader uses the point row, without downloading protein names or individual structure indices.

## Shape coordinates

1. Read the model's checked little-endian C-alpha coordinates in thousandths of an ångström. Find the minimum and maximum per axis over **all** residues. Let `S` be the largest of the three axis spans.
2. For an axis coordinate `v` with bounds `L,H`, encode `127 × (2v − H − L) / S`, rounded to the nearest integer with exact ties away from zero. If `S = 0`, write zero on all axes. All three axes use the same scale. The resulting coordinates fit in signed bytes from −127 to 127. Use the deposited x and y for the front orthographic projection, with y increasing upward. A 32-pixel full-width glyph has scale `16/127` pixels per unit. Depth remains available as z.
3. Start with the first and last residue, or just the first for a single residue. For each interval between selected residues, compute the squared distance from each intervening quantized coordinate to the finite 3D line segment joining the interval endpoints. Before or after a segment, use distance to the nearer endpoint. A zero-length segment uses distance to its one point. In the interior, with endpoint difference `d` and displacement `a` from its start, the squared distance is `(|a|²|d|² − (a·d)²) / |d|²`.
4. Select the residue with the largest such distance across all intervals, breaking exact ties by smallest source index. Compare rational distances exactly. Continue to 32, then 64 residues, or stop after selecting every residue. Emit selected coordinates in source sequence order. The coarse level is a subsequence of the fine level. Short models have no padding.

The output omits residues, absolute scale, orientation alignment between proteins and confidence. It does not support measuring distances or comparing folds. Colour continues to describe the map category. The full-resolution structure page retains source distances and confidence.

## Spatial groups

Start with all eligible rows. Split groups larger than 64 at the median after sorting by the released float32 x coordinate at even depths and y coordinate at odd depths. Use the row number to break ties. The lower half receives `floor(n/2)` rows. Visit the lower half first. Sort each final group by ascending row. Use the exact minimum and maximum released x/y of its rows for the bounding box. This rule works for coincident positions and produces zero groups when the allowlist is empty.

## Directory and pack

Integers and floats are little-endian, fields have no alignment padding and hashes are raw 32-byte SHA-256 digests. All offsets start at zero.

| Directory header offset | Type | Field |
| --- | --- | --- |
| 0 | 4 bytes | ASCII `GCSD` |
| 4 | u16 | Version 1 |
| 6 | u16 | Header size 84 |
| 8 | u32 | Total number of atlas point rows |
| 12 | u32 | Number of eligible rows |
| 16 | u32 | Tile count |
| 20 | 32 bytes | SHA-256 of the entire edition's points file |
| 52 | 32 bytes | SHA-256 of the entire shape pack |

Each tile follows the previous tile immediately. Read a u16 row count, four float32 values (min x, min y, max x, max y), then two u32 values per row (atlas row, deposited residue count). Next come two range descriptors, one per detail in ascending order. Each holds a u32 offset, u32 length and SHA-256 of the exact range. Directory size is `84 + 8 × eligible rows + 98 × tiles`.

In each range, each directory row contributes its u32 row number and exactly `min(detail, residue count)` interleaved xyz triples of signed bytes. Ranges fill the pack contiguously in directory order. No range exceeds 12,544 bytes. A client authenticates the directory against its manifest, checks map and pack identity, row uniqueness, spatial ownership, ranges and total lengths, then requests a chosen range with `Range: bytes=start-end`. Require HTTP 206, exact Content-Range including the pack length, no transformation and the checked range hash. Reject a full-pack response before consuming its body. Per-row ownership and the permitted coordinate domain are verified before drawing.

The [shared binary example](../../packages/protocol/vectors/map-shapes-1.json) encodes three point rows with one eligible shape. Its two identical ranges each contain row zero and three vertices, centred and uniformly scaled from the example in the [Forge test](../../forge/src/forge/atlas/test_map_shapes.py).
