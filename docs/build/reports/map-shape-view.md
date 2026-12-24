STATUS: DONE
Exit criteria: 4 of 4 passed.

The map replaces uncrowded points with projected backbones from the same atlas edition. **Compare shapes** checks the selected accession and its placed row before centring the neighbourhood. Invoking it again restores that comparison after a pan. The first frame draws points. The protein record and both walkthrough steps remain accessible without the shape data.

**Geometry and loading.** A 32 CSS pixel outline needs 36 pixels of clearance from the nearest placed centre along at least one screen axis. A 64 pixel outline needs 68. Crowded centres, missing models and fragmented proteins stay dots. The renderer keeps the deposited orientation, scales each chain to its own bounds, and preserves protein role colour. The method note explains the projection, orientation and scale. Focus and hover labels choose a side with space. The picking test reaches a 64 px outline 33 px from its centre.

The directory is requested only after the points frame and a sufficiently magnified view with an uncrowded candidate. The query reader verifies it and each visible tile range. Coarse geometry loads first and the finer range follows at higher magnification. At most two requests are in flight, with 12 tiles per view, 24 cached ranges and 128 outlines. A zoom or pan cancels obsolete ranges. The renderer releases old geometry on replacement and cleanup. An unavailable or damaged range leaves its verified points or earlier verified traces visible and reports the failure. A retained edition without shapes keeps its original map.

**Submitted work.** The implementation uses one instanced point draw and one instanced draw of projected segments. Each segment has a round-ended stroke with width in CSS pixels. This differs from the spike's one-device-pixel line strip. Counts of submitted instances come from wrapped WebGL calls, triangles and draw calls from three.js, and input buffer bytes from their typed arrays. Driver allocations and render targets are excluded. No full-resolution model is requested by the map.

| Full p53 view, DPR 1 | Zoom in CSS px per map unit | Points / traces | Segments | Draws | Input bytes |
|---|---:|---:|---:|---:|---:|
| 375 × 812 | 380 | 20,321 / 3 | 189 | 2 | 187,005 |
| 375 × 812 | 742.19 | 20,321 / 3 | 189 | 2 | 187,005 |
| 1440 × 900 | 380 | 20,319 / 5 | 315 | 2 | 189,651 |
| 1440 × 900 | 742.19 | 20,321 / 3 | 189 | 2 | 187,005 |

At 380 px/unit the full phone view put TP53, RELA and RELB at viewport centres (187.5, 320.7), (239.9, 284.4) and (263.1, 324.0). Hovering each returned its gene. All three were visible above the controls in both themes. Their 32 px outlines grew to 64 px after three further zoom steps, with all three still on screen. The p53 label moved left to clear RELB. The lighter sample needed only 40 px/unit to compare the same selected protein with its own neighbours. These are actual captures of the local app on Chrome with ANGLE Metal, using the full data worker's files served through local request interception for the full check and the local Worker emulator for the sample. Phone size refers to the viewport.

**Checks run.**

- The web type check and production build passed. The client entry bundle was 117.72 kB gzip in Vite's report, and the separately loaded shape reader/scheduler was 2.87 kB.
- `corepack pnpm --filter @genomecanvas/engine --filter @genomecanvas/protocol test` passed 51 engine and 113 protocol tests. Changing the required 64 px clearance to 6,800 made the exact p53 neighbourhood test fail. Restoring 68 returned all three focused geometry tests to green.
- `corepack pnpm --filter @genomecanvas/web exec playwright test e2e/map-shapes.spec.ts` passed six Chromium tests against the new sample. They exercised held and damaged ranges, a zoom out during a fetch, a shape-less edition, actual picking beyond the previous dot radius, repeated comparison and budgets for actual submitted geometry.
- Inspected 375 × 812 and 1440 × 900 in light and dark with reduced motion. The shape-free retained sample walkthrough opened p53 and advanced to titin, with the point map fitted for titin. The new sample shapes and the full three-protein comparison were inspected separately. The combined edition's final walkthrough digests belong to the lead's integration check.

**Fixed-path measurement.** With the full edition already served by a local Vite development build, run from the repository root:

```sh
node apps/web/scripts/measure-map-shapes.mjs http://localhost:5173/ 180
```

The harness runs a deterministic pan and zoom, records raw frame intervals, median and maximum intervals, p99, average of the slowest one percent converted to fps, synchronous readback duration and maximum submitted geometry. A held range gives a points-only pass at the identical camera used for loaded shapes. Each report includes browser version and the actual backend. An eight-frame sample smoke run produced zero segments for the held-range pass and 189 for the shape pass, both starting at exactly 40 px/unit. The lead owns the sustained full-edition measurement. Neither that smoke run nor the earlier M3 Pro line-strip spike establishes the production M1 Air performance target.
