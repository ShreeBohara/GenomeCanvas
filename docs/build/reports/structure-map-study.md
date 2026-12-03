STATUS: DONE
Exit criteria: 3 of 3 passed.

![Two captures of the same p53 neighbourhood on the full atlas, with 32 and 64 pixel backbone markers](../visuals/structures/map-marker-study.webp)

At 32 CSS pixels the compact blue region and orange extensions can be distinguished by colour. At 64 pixels the long extensions and the loop on the right can be followed by eye. Individual residues and the path through the blue core are unclear at both sizes. These colours represent predicted local confidence. The surrounding dots retain their usual protein role colours.

Both circles cover the centres of two other proteins in this view. RELA is 7.28 pixels from p53 and RELB is 8.63 pixels away. The next closest, NFATC4, is 41.78 pixels away. The 64-pixel marker uses four times the area of the smaller marker. Try it as a temporary view for one selected protein, with an easy return to the ordinary points. This capture measures one neighbourhood. It gives no frame-rate or crowding estimate for drawing thousands of backbones. Proteins with independent pieces or missing models retain their map points.

**Source and projection.** The full edition was `b47be3bb719da170935fbe122c7b0dfb2d7018f9c83921594600092d6af30d59`. Its p53 record, P04637 at zero-based row 3433, supplied AlphaFold DB v6 fragment 1, residues 1–393. The verified model range has SHA-256 `057e2c89a2bd6fdfdc64fb2ba3bf0f6371a3a9101d9c5151b815d30f7b86e714`. The protein-page renderer drew its fixed default orientation at each target size using all 393 alpha carbons. Each marker shows a flat projection of the lit tube on a circular background. Marker size is chosen for reading and conveys no molecular scale.

The map’s p53 coordinates are approximately (−48.6761, 47.9477). Zooming around that point on the actual 1440 × 900 map took the camera from 17.63 to 43.37 CSS pixels per map unit. Projecting the coordinates through the rendered camera and canvas bounds placed p53 at (555.00, 530.04) in the viewport. The helper checked this against the live TP53 label to within one pixel, centred the study marker there, and shifted the label to clear its edge. The two 420 × 280 crops use the same camera and preserve native CSS-pixel scale.

**Reproduce.** With this full atlas served locally, run the command below from the repository root, changing the local origin if needed. Chromium opens the pinned protein page and the actual map, checks both editions, and writes the comparison. Two runs gave identical projected centres, neighbour counts and a 25,162-byte WebP with SHA-256 `1cb0cb3bdbb29603dea266bc883909a0d691d0bc5f4b7b977f76268bb7dd794b`.

```sh
corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source scripts/study-backbone-map.mjs http://localhost:5173 b47be3bb719da170935fbe122c7b0dfb2d7018f9c83921594600092d6af30d59
```
