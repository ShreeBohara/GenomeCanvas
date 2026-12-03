STATUS: DONE
3 of 3 exit criteria passed.

The Chromium tests cover the existing atlas search through **Open protein page**, a direct visit and reload, keyboard use of **Find in current atlas**, and browser Back and Forward. They require the exact accession URL, heading and title, so the atlas shell or a catch-all route alone cannot pass. The direct record for P01858 retains the release's exact missing-position reason and shows the missing gene symbol. WebGL contexts were disabled for that case. The record rendered without a canvas and made zero requests for a WebGL context.

A same-document navigation replaces the healthy record with a refusal for P00000. The refusal receives keyboard focus, gives a route back and clears the earlier evidence. Both editions refuse an unknown pin and a valid, equal-size index with a different SHA-256. Invalid and incomplete edition links make no release requests. In the full suite, a pinned sample record opens under a full-default build, and the sample refuses HBB P68871, which appears in the full edition. Back restores each pinned record. The full suite also distinguishes A2JGV3 and P0CF51, which share the TRGC1 symbol.

The tests independently read the Forge's JSON and little-endian points and hash the source bytes. They compare the visible identity, coordinates or missing reason, evidence row, source links, filenames, checksums and UniProt attribution with those bytes. For A0A024RBG1, both editions give 181 amino acids and the displayed position (52.356, 1.065).

| Edition | Zero-based row | Shorter | Same length | Longer | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sample | 0 | 42 | 3 | 155 | 200 |
| Full | 1 | 3,069 | 27 | 17,333 | 20,429 |

The tests also serve a separately pinned, modified index in each edition. They change the selected length to 34,351 and require the newly verified filename and digest, 199 or 20,428 shorter proteins, one equal protein and zero longer proteins. The pinned page must avoid both the current manifest alias and the unaltered protein index. This distinguishes a comparison calculated from the loaded edition from values taken from the normal releases.

Each edition passed keyboard access to the source links, document overflow checks and axe at 1440 by 900 and 375 by 812 in light and dark with reduced motion. All eight audits returned zero violations.

| Run | Result |
| --- | --- |
| Focused atlas-to-record test on baseline `aae6de8` | 1 failed in 6.7 seconds. Search focused the accession and the assertion found no **Open protein page** link. |
| Targeted sample spec on product commit `38518a0` | 9 passed in 13.0 seconds |
| Targeted full spec on product commit `38518a0` | 11 passed in 13.0 seconds |
| Web typecheck, Biome check on the four test files and staged whitespace check | Passed |

I loaded both Forge outputs into an isolated local Worker using `corepack pnpm release:local` and `corepack pnpm release:local:full`. The uploader printed seven and nine verified objects respectively. I built each edition with its usual configuration and ran its normal Playwright suite filtered to `protein-page.spec.ts`, with a temporary config that changed the preview port to 4187. The cross-profile test serves the built sample bytes at the sample URLs so that the normal full suite does not depend on a second local bucket upload. That case skips when the sample has not been built.

Tests commit `448c714`. These runs cover desktop Chromium with software WebGL available for the atlas. Full repository gates, visual sign-off and publication remain with the lead.
