STATUS: DONE
Exit criteria: 3 of 3 passed.

Use the existing WebGL2 engine with one batched line-strip draw alongside points. The whole map is too crowded to show outlines. In a sufficiently magnified neighbourhood, the three proteins around p53 can each show a 32 CSS pixel chain. [Point baseline](../visuals/map-shapes/spike-points.png) · [Same camera, 64-vertex outlines](../visuals/map-shapes/spike-64.png).

### Full-atlas measurement

Edition `b47be3bb719da170935fbe122c7b0dfb2d7018f9c83921594600092d6af30d59` contains 20,324 placed proteins, of which 20,075 have single predictions. The stress pass submitted each of those chains once, plus 249 fallback points. Every coordinate came from a digest-verified model. The 105 unplaced proteins have no geometry.

MacBook Pro with Apple M3 Pro and 18 GB, macOS 27.2.1, headless Chrome 158.0.8127.107, ANGLE Metal on Apple M3 Pro, WebGL2. At 1440 × 900 CSS pixels and DPR 1, one deterministic pan/zoom cycle took 120 requestAnimationFrame intervals after 24 warm-up frames. Each pass used hardware elapsed-time queries on all 120 frames. The p53 camera moved between 360 and 380 px per map unit. Each of the six passes had 16.7 ms median, 16.8 ms p99, 16.8 ms maximum frame interval and zero intervals over 25 ms. The inverse p99 was 59.5 fps. The local view submitted a fixed set that includes a narrow margin outside the viewport.

| View | Points / chains | Vertices per chain | Draws | GPU input bytes | GPU ms median / p95 / p99 / max |
|---|---:|---:|---:|---:|---:|
| Whole map | 20,324 / 0 | — | 1 | 162,592 | 0.54 / 0.55 / 0.55 / 0.73 |
| Whole map | 249 / 20,075 | 32 | 2 | 2,172,108 | 2.32 / 4.05 / 4.19 / 4.54 |
| Whole map | 249 / 20,075 | 64 | 2 | 4,098,252 | 4.04 / 7.49 / 9.05 / 9.11 |
| Neighbourhood | 15 / 0 | — | 1 | 120 | 0.16 / 0.30 / 0.30 / 0.30 |
| Neighbourhood | 9 / 6 | 32 | 2 | 1,929,360 | 0.30 / 0.30 / 0.31 / 0.36 |
| Neighbourhood | 9 / 6 | 64 | 2 | 3,855,504 | 0.30 / 0.30 / 0.30 / 0.30 |

The prototype uses two attribute buffers (point positions and shape centres with texture indices), and one signed RGB texture for traces. Input bytes include shelf padding and exclude driver allocations, shaders and render targets. The prototype loads the full texture even in the neighbourhood. The timing covers drawing after preparation. Transfer, tile decoding, picking, labels and the application were outside that loop. The M1 Air target and phone rates require measurements on those devices.

### Representation and fidelity

For each chain, keep its original axes, subtract its complete bounding-box midpoint and scale the longest axis to 254 signed integer steps. Preserve both endpoints and sequence order. Short chains repeat vertices to fit the strip. The benchmark and images use evenly spaced residue indices. With row IDs in a separate uint16 stream, 32 and 64 vertices respectively cost 1,967,350 and 3,894,550 total bytes, or 1,909,758 and 3,775,356 with gzip level 9. These are local byte sizes for entire streams. The release's full backbone pack totals 210,452,354 bytes.

For every source residue, measure distance to the corresponding reduced segment, including quantization, at a glyph extent of 32 px. Across all eligible models the median per-chain 3D RMS was 1.87 px at 32 vertices and 1.08 at 64. The 95th percentile of each chain's worst deviation was 10.28 and 6.04 px. Large folds can disappear when long chains are reduced.

In a second comparison, 128 systematically spaced eligible rows and the three named proteins supplied 131 chains. Quantize all vertices, then preserve the endpoints and repeatedly split at the source vertex farthest from its current finite 3D chord. Compare distances as exact rational numbers and break ties by lowest residue index. In a fixed XY projection, the 95th percentile of per-chain maximum error fell from 8.27 to 6.33 px at 32 vertices and from 4.39 to 3.06 px at 64. At 64 adaptive vertices, maximum projected errors for TP53, RELA and RELB were 1.38, 1.91 and 1.60 px. Choose the adaptive reduction and send 64 vertices where the outline can be read. Keep the smaller reduction available to load first.

### Crowding and interpretation

For a 32 × 32 px glyph with a 4 px gutter, require the maximum of horizontal and vertical separation to every other placed centre to be at least 36 px. Compare all centres, including proteins without models. This conservative test keeps every eligible pair's glyph rectangles apart. At the previous 43.37 px/unit camera, p53 and RELA are 7.28 px apart in Euclidean distance, RELA and RELB 5.24 px. All three stay dots. At the same relative coordinates p53 passes the square test above 261.04 px/unit and both neighbours above 345.45. All three appeared as shapes at the tested 360 px/unit. The complete local candidate set contained six eligible shapes and nine dots.

A glyph depicts one flat projection of a predicted protein. A crossing has no depth information. Equal marker sizes convey no shared physical scale. Similar map positions do not imply a common deposited orientation. Retain protein role colour on the map and reserve local confidence colour for the residue viewer. Keep missing models and independent fragments as points. Never draw a link between fragments. Keep shape bytes behind one optional authenticated spatial directory, with checked tile ranges, after first paint.

### Reproduction

Run from the repository root with the existing full edition, Forge environment and Playwright. The first two commands print the reduction and geometry measurements. The third prints the browser/backend, submitted geometry, GPU times and frame intervals and writes screenshots into the ignored output directory.

```sh
forge/.venv/bin/python tools/map-shape-study/prepare.py build/release/atlas-full build/shape-study
forge/.venv/bin/python tools/map-shape-study/compare.py build/release/atlas-full build/shape-study
node tools/map-shape-study/run.mjs build/shape-study metal
```

The harness also accepts `swiftshader` to measure software WebGL separately. The camera paths and backend selection are in the checked-in study. The full release was read without rebuilding it.
