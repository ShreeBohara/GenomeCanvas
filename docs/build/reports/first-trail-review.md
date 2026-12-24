STATUS: DONE
3 of 3 exit criteria passed.

## Release evidence

Read `build/release/atlas-sample` and `build/release/atlas-full` independently with Python's standard library. Hashed the original manifest bytes, checked the byte length and SHA-256 of all five assets in each manifest, and decoded the little-endian `points/1` header and coordinates with `struct`. The rows with two NaNs matched the unplaced index in both releases.

| Release | Manifest SHA-256 | Placed / reviewed | p53 row | Titin row |
| --- | --- | ---: | ---: | ---: |
| Sample | `b52f02eab45187de26627f9f6903c92f405dad59da478a2cae387bc888a8e0ac` | 195 / 200 | 66 | 169 |
| Full | `0db0aa8867bda9d30f7e803de4d74df51a9b8246fa2a8431ebd949cf892dabae` | 20,324 / 20,429 | 3,433 | 14,425 |

Both records identify p53 as P04637 / TP53, with a 393-residue canonical sequence and predicted coordinates `(-48.67607116699219, 47.94765853881836)`. They identify titin as Q8WZ42 / TTN, with a 34,350-residue canonical sequence and two NaN coordinates. Both unplaced records say, “Longer than 12,000 residues. UniProt computes no embedding for sequences this long, so this protein has no place on the similarity map.” The manifests label the position as predicted and cite the same UniProt 2026_04 source, including the ProtT5 embeddings.

## Browser verification

`corepack pnpm --filter @genomecanvas/web exec playwright test e2e/trail.spec.ts --workers=1` returned **18 passed (11.0s)** against the integrated sample preview from `b546049`. It exercised both steps, release-derived lengths and coordinates, exact open and copied links, restoration in a second context, reload and browser history, returning to the ordinary atlas, and selecting the same protein through the focus command. It tested malformed, missing, duplicated and conflicting parameters, the wrong release pin, a one-byte manifest change preserving the parsed JSON, a deferred evidence file, and a failed evidence request with recovery. Both steps also worked with WebGL disabled. The clipboard denial case moved focus to the real link and opened the same step in a new tab.

The 375 × 812 dark phone case used keyboard navigation and reduced motion. The p53 focus used two observed camera snapshots. A targeted rerun after adding the viewport assertion returned **1 passed (2.5s)** and confirmed that at least 90% of the p53 pin was in view. The light desktop and dark phone axe audits returned no violations with evidence open. TypeScript checked the web test project, and Biome checked the new spec.

## Corrections

The first browser run against `c38c75e` returned **14 passed, 4 failed (33.1s)**. All four failures isolated the same missing source name. The evidence panel had shown the UniProt version but omitted the source description that identifies the embedding dataset. The corrected panel passed the browser assertions against the manifest's source name and version. Source review also found that the empty clipboard status had been removed from the accessibility tree. The follow-up in `5dca117` keeps it available for the first announcement.

Browser verification in this work order used the sample release. The full release evidence was verified from the files independently.
