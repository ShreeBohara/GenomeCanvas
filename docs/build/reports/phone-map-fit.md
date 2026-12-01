STATUS: DONE
3 of 3 exit criteria passed.

## Direct titin links

The fixed 48-pixel margin on each edge left only one pixel for the cloud when the map was shorter than 96 pixels. The sample notice also left no canvas height at 360 × 640. The engine now limits the total margin to one quarter of each usable axis, after any insets. The verified phone walkthrough keeps a minimum height for its map and leaves the controls beside the drawing. At 360 × 640 the step title clears the sticky Previous and Next buttons. The explanation and evidence are available by scrolling the reading pane.

I measured both reviewed editions on local Chromium from a sample-default app. I read each release’s point file independently of the renderer and projected its finite positions from the rendered camera and the canvas’s CSS box. All figures are CSS pixels, rounded to two decimal places. The full edition link used the cross-edition header.

| Viewport | Edition | Canvas before → after | Cloud before → after |
|---|---|---|---|
| 360 × 640 | Sample | 360 × 0 → 221.22 × 115.19 | No visible canvas → 92.26 × 86.39 |
| 360 × 640 | Full | 360 × 73.55 → 221.22 × 115.19 | 1.04 × 1 → 90.26 × 86.39 |
| 375 × 812 | Sample | 375 × 60.14 → 236.22 × 128 | 1.07 × 1 → 102.52 × 96 |
| 375 × 812 | Full | 375 × 140.63 → 236.22 × 140.63 | 46.62 × 44.63 → 110.19 × 105.47 |
| 1440 × 900 | Sample | 1108.81 × 628.66 | 568.82 × 532.66 |
| 1440 × 900 | Full | 1108.81 × 667.78 | 597.40 × 571.78 |

The 195 sample and 20,324 full positions all fit clear of the controls, with no titin marker. I inspected the phone and desktop layouts in both themes for both editions. The four desktop PNGs matched their before-state files byte for byte.

## Regressions

- Before the fix, the engine tests returned `1 failed | 47 passed`. The short-canvas test expected the top extent at 10.5 pixels and received 32.5. After the fix, `corepack pnpm --filter @genomecanvas/engine run test` returned `48 passed`.
- Before the fix, both new sample phone checks failed. At 375 × 812 the projected cloud was 1 pixel high against the test’s 80-pixel threshold. At 360 × 640 the fit button had a viewport intersection ratio of 0.
- After the fix, the two sample phone cases passed. The short case checks the released positions, full placement of the controls and step buttons, the step heading’s clearance, and both button and keyboard zoom and fit. The other case checks that the final camera after Next exactly matches a direct titin link.
- The existing reduced-motion check recorded exactly two distinct cameras when entering p53 from the keyboard. The existing phone accessibility audit also passed with the sources open.
- The local production preview passed all 31 tests in `e2e/atlas.spec.ts` and `e2e/trail.spec.ts` in 24.8 seconds. The targeted real full-release case in `e2e-full/full.spec.ts` passed in 3.4 seconds.
- Web TypeScript type checks and Biome lint and formatting checks passed.

The change and its tests were committed in an isolated `v2` clone. The lead runs verification on the integrated build.
