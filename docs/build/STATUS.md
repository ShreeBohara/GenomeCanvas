# Build ledger

The evidence behind [`PROJECT.md`](../../PROJECT.md), which is where the project's current state, its plan and the owner's decisions now live. This file records how each step was verified, what was measured, the follow-ups found along the way, and the log. The lead maintains it; workers read it and do not edit it.

## Verification record

### Predicted protein structures, 2026-12-02

Every current protein page has an AlphaFold DB v6 prediction or a recorded reason for its absence. The owner brought this step forward while reader sessions are being arranged. Three GPT-6.2 Astra workers at high reasoning built the source reader, scientific release and page in separate v2 clones. The lead checked the integrated outputs against the original sources. [Source report](reports/structure-input.md) · [Release report](reports/structure-release.md) · [Page report](reports/structure-page.md) · [Decision 16](../adr/0016-show-independent-alphafold-models.md)

| Full release check | Lead’s result |
|---|---|
| Every reviewed accession | 20,169 single predictions, 214 proteins in pieces, 46 explained gaps. Of 98 archive gaps with UniProt links, 95 returned a usable pinned model. Three returned HTTP 404. The remaining 43 lack both an archive model and a link. |
| Independent source comparison | A separate reader used PDB DBREF, SEQRES and fixed-column atom records for all 23,314 reviewed archive models. For the 95 supplements it independently verified each raw mmCIF hash and read the mapped C-alpha atoms. All 23,409 byte ranges matched across 15,032,311 residue observations, including overlaps. The lead also independently reconstructed every archive protein's sequence and compared it to this edition. A separate check expanded the original mmCIF secondary-structure intervals and compared every residue with the table. It matched all 15,032,311 assignments across the 23,314 archived models and 95 supplements. [Repeat the PDB coordinate check](../../tools/check_pdb_backbones.py) |
| Different source sequences | 42 proteins, including A6NDL7, whose source has 271 residues and current sequence has 214. The original model stays visible with its source numbering and a warning above the drawing. The release tables carry the individual edits. |
| Build on this Mac | Normal full command, verified cached downloads, all stages rebuilt. Total 212.7 s, structure stage 127.0 s, peak 1,586 MB. Both profiles passed all 59 data checks. The 200-protein sample contains 644 models, including every titin fragment. |
| Independent Linux rebuild | Ubuntu verified the 5,177,506,304-byte archive in 5,715.5 s. The full build then took 287 s, including 149.3 s in the structure stage, and used 1,940 MB peak memory. All 59 data checks passed. Every one of the 113 full-edition files matched the macOS SHA-256 inventory, including both manifests. The offline sample matched all 34 files. [Full Linux build and artifacts](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/47048893977) · [Sample Linux build](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/47052456910) |
| Release integrity | A flipped final byte of the sample pack and an extra table file both failed the release inventory check. The original sample matched all 34 files across two local checkouts. The full Mac inventory contains 113 files. The full pack is 210,452,354 bytes. [Sample inventory](../../forge/checksums/sample.json) · [Full inventory](../../forge/checksums/full.json) |
| Walkthrough and saved editions | All five earlier map and reading files in each profile keep their hashes. The p53 and titin walkthrough now accepts the two independently checked new manifests alongside the original two. The lead reopened an actual retained pre-structure full edition after replacing the current alias. It reported its historical evidence and requested no model. |
| Interaction and speed | Clean checkout, 441 TypeScript, 251 Python and 107 sample browser tests passed. The full production preview passed 39 browser tests. Initial JavaScript measured 115.5–115.6 KB gzip across the clean builds, against 150 KB. On a 50 Mbit/s, 20 ms local Chromium profile, five fresh contexts after one warm-up gave median first contentful paint 184 ms before and 188 ms after. The protein heading painted at 442.5 and 444.1 ms. The record and evidence stayed readable when the structure response was held back. |
| Drawing on a phone-sized screen | At 375 × 812 and double pixel density, the median of 15 keypress-to-draw times was 2.3 ms for p53, 5.0 ms for titin's first fragment and 8.3 ms for the longest single model (Q9P273, 2,699 residues). These are local Chromium measurements on a Mac. Switching titin from fragment 1 to 166 fetched only the two requested ranges. Reset reproduced the starting pixels. Firefox 159 also fetched the 5,502-byte p53 range, rotated and restored exactly, and opened titin fragment 166 (residues 33,001–34,350). |

The lead viewed both themes at 1440 × 900 and 375 × 812. All eight screenshots of p53 were pixel-identical after the touch fix. The comparison below uses the full edition. The last image shows titin fragment 166, the older A6NDL7 sequence, the recorded P49895 gap and the historical p53 edition. [Before on desktop](visuals/structures/before-desktop.webp) · [Before on phone](visuals/structures/before-phone.webp) · [After on desktop](visuals/structures/page-desktop.webp) · [After on phone](visuals/structures/page-phone.webp) · [Desktop drawing](visuals/structures/structure-desktop.webp) · [Phone drawing](visuals/structures/structure-phone.webp) · [Four model cases](visuals/structures/model-cases.webp)

A separate map study rendered all 393 p53 coordinates at 32 and 64 CSS pixels on its real point in the full atlas. The lead reproduced the comparison byte for byte. Both sizes covered the centres of RELA and RELB. The larger glyph made the low-confidence extensions easier to follow. [Comparison](visuals/structures/map-marker-study.webp) · [Evidence and reproduction](reports/structure-map-study.md)

The first Linux browser run caught Chromium discarding a Reset tap immediately after a fast rotation. A trace confirmed the button received the touch, and placing the whole plate in view did not restore the click. A matching Linux browser reproduced the failure. Consuming the drag on the drawing fixed it. The same browser then passed all ten repeated touch checks, including single-step zoom and dragging off a button. Both Linux CI runs passed all browser tests on the fixed viewer. [Fixed push CI](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/47052456910) · [Fixed PR CI](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/47052464090) · [Initial CI](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/47048894046)

### Shared protein link previews, 2026-12-02

Before this change the first response for BRCA1 contained only “Human proteome · GenomeCanvas”. The browser filled in the protein name later. The existing Worker now reads the exact edition's verified protein index and writes the name into the shared page template before sending it. The social title begins with the atlas edition so it stays visible when a client shortens a long name. The description carries the edition fingerprint and the UniProt release. One square image reuses the atlas mark. [Local rendering of two real responses](visuals/protein-pages/link-previews.png)

- **What a preview reader receives.** The lead independently rebuilt both releases from pinned inputs. Each passed 57 data checks and all six files matched the originals. A separate HTML parser compared the first 1,536 bytes for all 200 sample records and 61 full-atlas records with the original names, source version and manifest digest. It checked the destination, share image, unavailable links and the ordinary homepage. With JavaScript disabled, Chromium, Firefox and WebKit read the current full and saved sample BRCA1 previews. The local tests exercised Open Graph and Twitter summaries. A public messaging service has yet to fetch a deployed URL. [Open Graph fields](https://ogp.me/) · [How Slack fetches a link](https://api.slack.com/robots)
- **A saved link after an update.** In a disposable local preview folder the lead published a sample copy, then changed one name and the source version in a second test edition. The current link picked up the change, including literal quotes, an ampersand and non-ASCII text. The saved link retained the original name and version. A mismatched index hash produced HTTP 503 and withheld the record metadata. Invalid addresses returned 400 and missing records or unavailable saved editions returned 404.
- **Reading and delivery.** The interactive BRCA1 page opened at 375 × 812 and 1440 × 900 in both themes, with zero axe findings or horizontal overflow. The response can serve a byte range to a preview reader and a complete page to a browser. Only protein paths gained Worker routing. The Worker reads the current manifest on each visit and keeps one verified name index per profile and storage binding. A cold full lookup reads the 3.25 MB index. Hosted CPU time remains unmeasured. [Cloudflare routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
- **Acceptance.** The local project checks passed lint, formatting, types, 417 TypeScript tests, 220 Python tests and 98 sample browser tests. All 30 full-atlas browser tests passed. The initial JavaScript download measured 115.1 KB gzipped against the 150 KB budget. GPT-6.2 Astra workers handled [release lookup](reports/protein-preview-data.md) and [HTML delivery](reports/protein-preview-html.md). GPT-6.2 Sol wrote the [independent regression tests](reports/protein-preview-review.md). Each worked in a separate checkout at high reasoning.

### Individual protein pages, 2026-12-02

On the previous build, opening `/p/P38398` directly showed “Not Found”. Protein selection worked in the map inspector. The new page opens from that inspector or a direct address. Its normal link follows the current edition. A second link includes the exact edition and manifest digest for future reference.

- **Identity and coverage.** The lead rebuilt both releases from pinned local inputs in a fresh checkout. All six files in each matched the originals byte for byte. Both passed 57 data checks. All 20,429 full accessions were unique, as were the 200 in the sample. The full release contained 148 records without a gene symbol and 58 nonempty symbols shared by multiple records. The page uses the accession for its address. UniProt documents this as a stable identifier. [EMBL-EBI identifier reference](https://www.ebi.ac.uk/uniprot/japi/javadoc/uk/ac/ebi/kraken/interfaces/uniprot/UniProtId.html)
- **What the page says.** The lead independently read the complete protein index, decoded the binary coordinates and verified the source files against SHA-256. In the full edition BRCA1 has 1,863 amino acids, with 19,852 sequences shorter, two the same length and 575 longer. In the sample, the counts were 175, one and 24. Both include the selected sequence. Separate tests opened titin, a record without a symbol and two distinct accessions sharing MT-RNR2. Chromium, Firefox and WebKit showed the expected values, linked to the exact bytes and rendered the cold page with graphics disabled. [Page on desktop and phone](visuals/protein-pages/record.webp) · [Release evidence](visuals/protein-pages/evidence.webp)
- **Edition changes and refusal.** In an isolated browser test the lead changed one protein length and its source hashes in a second local test edition. History and the saved link recovered the earlier length and index. An installation with only the matching current manifest supplied its exact bytes as a snapshot. A later alias with the wrong hash, a damaged positions file and absent UniProt provenance each withheld the claims. The normal data and local storage were untouched by this probe.
- **Readability and speed.** The lead checked phone and desktop sizes in light and dark and exercised the longest record name and longest unbroken name segment at the width limits. Eight axe checks at widths from 360 to 2,560 pixels found zero violations or horizontal overflow. The final production BRCA1 page scored 100 for performance and accessibility in each of three local Lighthouse runs. An earlier series during development scored 70, 100 and 96 for performance, with a 2.58-second unattributed main-thread task in the first trace. These are local measurements. The browser opens the page without fetching the graphics engine. The record adds a deferred 3.4 KB of gzipped JavaScript.
- **Acceptance.** The lead ran `corepack pnpm check:all` and `corepack pnpm e2e:full` in the independent checkout. Lint, formatting, type checks, 402 TypeScript tests, 220 Python tests, 93 sample browser tests and 23 full-atlas browser tests passed. Initial JavaScript measured 115.1 KB gzipped against the 150 KB limit.
- **Work orders.** Two GPT-6.2 Astra workers handled [routing and evidence selection](reports/protein-page-route.md) and [the reading surface](reports/protein-page-reading.md). GPT-6.2 Sol wrote the [independent browser checks](reports/protein-page-review.md). Each worked in a separate checkout at high reasoning. The lead added a reader-facing edition link during review. Browser document titles are specific to the protein. Crawlers and messaging previews that do not run JavaScript still receive the shared application shell.

### Offline reading and the phone map, 2026-11-30

The reader exercise began with a localhost address that another device could only use by running its own atlas. The new reading copy carries the two existing explanations and the evidence excerpts they use. The map and search tasks still take place in the interactive app. The repository and draft PR had no reader observations or scientific review when the lead checked.

- **Saved evidence.** The lead downloaded both editions by keyboard from each step, closed the app page and opened the saved files with scripts and networking disabled in Chromium, Firefox and WebKit. Each browser produced the same 5,022-byte sample and 5,024-byte full copy from either step. Every internal navigation link worked and neither file made an HTTP request. Independent decoding of the three cited files confirmed both protein lengths, p53’s rounded coordinates, titin’s missing-position reason and the index rows. The lead also checked the full SHA-256 values, UniProt attribution and licence against each edition. [Saved sample](visuals/offline-walkthrough/p53-titin-sample-b52f02eab451.html)
- **Recovery and presentation.** With a changed current manifest, a retained link still downloaded the original bytes. Changing a byte in the positions file withheld the download and explanation even when the reader opened titin. The files fit a 320-pixel-wide screen with no horizontal overflow or axe findings in either theme. Chromium’s A4 print placed both proteins on the first page and the evidence with its licence on the second. These checks used desktop browser engines and simulated phone viewports. [Screenshots](visuals/offline-walkthrough/reading-copy.webp)
- **Phone map.** On a 375 × 812 viewport, the sample’s plotted positions occupied one pixel in height. The full atlas used 39 pixels. The same positions now span 96 and 101 pixels respectively. On the 360 × 640 sample, the old canvas had zero visible height while reporting a successful draw. Both editions now draw an 86-pixel-tall plot at that size. The lead projected every finite release coordinate using the displayed camera. None fell outside the canvas or under the zoom controls. Opening titin directly or moving from p53 by keyboard restored the same camera with no titin marker. The full desktop plot still spanned 585 × 560 pixels. [Before and after](visuals/offline-walkthrough/phone-map.webp)
- **Short-screen heading.** The first GitHub Linux run caught the navigation bar covering 7.5 pixels of the titin heading at 360 × 640. The lead reproduced it locally with Verdana. Short screens now omit the decorative strip that repeated both protein names. The step heading and navigation remain. The lead measured 23.7 pixels of clearance with Verdana and 10 pixels when combining wider text and increased line height. The same direct and keyboard map checks still passed. [Original Linux run](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/46552108222)
- **Release rebuild.** A separate checkout rebuilt the sample and full releases from pinned local inputs. Each passed 57 data checks. All six files in each release matched the originals byte for byte. The PDF and HTML checks exercise reading and citation. Reader comprehension and scientific acceptance remain open.
- **Acceptance.** The integrated code passed lint, formatting, type checks, 393 TypeScript tests, 220 Python tests, 84 sample browser tests and 12 full browser tests in the separate checkout. Initial JavaScript measured 114.4 KB gzipped against the 150 KB limit. The lead also checked the download action by keyboard at 360 × 568 in portrait and 640 × 360 in landscape in all three engines. It remained visible and unobscured when focused.
- **Work orders.** GPT-6.2 Astra built the [offline copy](reports/offline-walkthrough.md). GPT-6.2 Sol independently tested the [saved file and failure handling](reports/offline-walkthrough-review.md), and a separate GPT-6.2 Sol worker fixed the [phone map fit](reports/phone-map-fit.md). All three used high reasoning and isolated checkouts.

### Durable, faster replay, 2026-11-30

The lead integrated the [reading and transfer work](reports/quick-replay.md), [edition retention](reports/lasting-step-links.md) and [recovery controls](reports/replay-recovery.md). A separate reviewer tested the combined app and local Worker. [Independent review](reports/replay-review.md)

| Cold reading in a phone-sized Chromium browser | Sample | Full |
|---|---:|---:|
| Earlier verified answer, simulated slow 4G | 5.71 s | 23.48 s |
| Verified answer after an atlas update, same slow profile | 3.17 s | 6.86 s |
| Map paint on that direct reading link | 6.08 s | 9.75 s |
| Verified answer at 50 Mbit/s and 40 ms latency | 0.38 s | 0.50 s |

Each figure is one local production-preview run with a fresh browser context. The slow profile used 150 ms latency and 200,000 bytes/s down. The lead marked when the verified heading, facts and evidence control were present, then opened the source panel. A separate phone probe opened the sample evidence at 3.62 s with the renderer deliberately stalled. The ordinary full atlas on slow 4G painted at 6.17 s and delivered names at 9.42 s. Previously the full ordinary name index took 23.33 s in the same profile.

- **Update drill.** The lead used the real uploader in a disposable local bucket, first publishing both original releases and then changing the formatting of their missing-position files. The resulting sample and full manifests and evidence filenames changed while their biological records remained identical. New browser contexts opened each saved step after the change. Its manifest and source links returned the earlier bytes. Return and Back reopened the correct current and saved editions. Separate Chromium, Firefox and WebKit runs followed both steps, checked sequence lengths and verified the exact edition links. [Phone](visuals/lasting-replay/phone.webp) · [Desktop](visuals/lasting-replay/desktop.webp)
- **Transport.** The lead read the actual server responses using Node HTTP. The full protein index transferred in 549,227 bytes instead of 3,248,445. Groups transferred in 35,644 instead of 131,739. Independent decompression matched both original SHA-256 values. Per-representation validators, raw byte ranges and immutable manifest caching passed. The reviewer reproduced a publication race where old headers accompanied a new body and confirmed the single-read correction.
- **Fresh build.** The first integration run failed 13 sample browser cases. A publication helper had changed the scientific generator’s code fingerprint, which correctly made the walkthrough refuse that unreviewed edition. The publisher now owns its additional filenames. Normal full and sample builds again produced their original reviewed SHA-256 values. This preserves the generator’s existing provenance check. Both releases passed 57 data checks.
- **Acceptance.** The corrected repository passed 389 TypeScript, 220 Python, 81 sample browser and nine full browser tests. First-load JavaScript measured 112.5 KB gzip. With evidence unavailable and graphics blocked, independent phone checks withheld the answer, restored it on Retry evidence without navigation, and verified the separate Reload page action. These runs used local storage and emulated viewports. Human comprehension, real-device use and hosted response times remain open.
- **Publication on the branch.** GitHub CI passed the preceding search milestone in both [branch](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/46463374130) and [pull-request](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/46463389756) runs. The reader-session and scientific-review requests are in section 9 of PROJECT.md.

### Reader search, 2026-11-30

The original full release returned 18 matches for “p53” and selected O14683 (TP53I11) on Enter. The sample happened to select P04637 (TP53). The lead independently read the pinned UniProt XML entry for P04637 and confirmed P53 is its curated gene synonym. Only that biologically verified alias was added. Exact accessions, primary symbols, whole names and the other 17 results retain their order. [Implementation](reports/reader-search.md) · [Independent review](reports/reader-search-review.md)

- On the real full atlas the lead used Enter to open TP53, ArrowDown and Enter to open TP53I11, and touch to open titin. Hovering the other option preserved the keyboard choice. The four phone and desktop views in light and dark showed the identity and selected row without horizontal overflow or page errors. [Phone](visuals/reader-search/phone.webp) · [Desktop](visuals/reader-search/desktop.webp)
- The peer review found two further selection errors. An input method’s Enter chose a result prematurely, and a very short phone viewport hid the selected symbol. The new regressions failed against the original and passed after correction. The lead separately dispatched a composing Enter, confirmed the query and prior protein stayed in place, then used an ordinary Enter successfully. With a simulated 160 px visual viewport the active symbol and accession stayed inside the list. [Edge-case checks](reports/reader-search-edge-cases.md)
- The complete local gate passed 370 TypeScript tests, 220 Python tests, 74 sample browser tests and 57 sample data checks. First-load JavaScript measured 111.0 KB gzip. GitHub passed both the branch and pull-request CI for the preceding walkthrough milestone. [Branch run](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/46461816174) · [Pull-request run](https://github.com/ShreeBohara/GenomeCanvas/actions/runs/46461830926)
- The full-atlas suite initially passed eight cases. Its slow-4G case received a truncated protein index with HTTP 200 and Chromium reported `ERR_CONTENT_LENGTH_MISMATCH`. The isolated slow case passed in 24.9 s. A subsequent run of all nine passed in 30.2 s with no threshold or retry-policy changes.

### First sourced walkthrough, 2026-11-30

The lead compared the exact sample and full manifest bytes and all ten referenced files against their SHA-256 values. An independent scan reconciled every absent coordinate pair against the unplaced rows. The pinned sample UniProt XML identifies P53 as a gene synonym for TP53. The [build report](reports/first-trail.md), [independent review](reports/first-trail-review.md) and [reader-readiness report](reports/reader-readiness-review.md) give the underlying checks.

- The complete local gate passed 367 TypeScript tests, 220 Python tests, 68 sample browser tests and 57 sample data checks. First-load JavaScript measured 110.7 KB gzip. Local Playwright runs one browser worker at a time on the shared development machine.
- On the full atlas the lead opened both proteins, checked their source links and lengths, opened a copied address in another context, and exercised Back and Return. Phone and desktop in both themes had zero horizontal overflow and no page errors. Fresh sample titin links opened in Chromium, Firefox and WebKit. These were desktop browser engines with emulated viewports. [Phone](visuals/first-trail/phone.webp) · [Desktop](visuals/first-trail/desktop.webp)
- The first full phone screenshots showed an empty map frame after a panel resize and off-screen navigation. Drawing the resized frame immediately and keeping the controls visible fixed both. A framebuffer test failed on the original build and passed after the fix. The lead watched the phone navigation assertion fail on the previous build. A final two-path test checks that a titin link and Next from p53 produce the same overview. The lead confirmed matching camera coordinates on both viewport sizes in the full release.
- In a cold Chromium phone session at 150 ms latency and 200,000 bytes/second, the sample map painted in 5.28 s, names arrived at 5.75 s and the lead observed the verified titin answer at 6.13 s. This exceeds the five-second replay target. Hosted transfer and reader comprehension still need their own evidence.
- The separate full-proteome suite passed all eight cases. The ordinary atlas painted in 136 ms and names arrived at 186 ms in one local run. The throttled full run recorded 6.10 s to paint and 23.33 s to names.

### Atlas reading milestone, 2026-11-30

The lead verified the combined app and renderer on `v2` at `3d6a58a` and repeated the checks after a phone layout correction. The individual [shell](reports/atlas-shell.md), [renderer](reports/atlas-marks.md) and [palette](reports/atlas-contrast.md) reports describe the workers’ isolated checks. These are the lead’s integration results.

| Check | Observed result |
|---|---|
| Complete suite | `corepack pnpm check:all` in a separate v2 clone with a frozen pnpm install and frozen uv environment. 349 TypeScript, 220 Python and 48 sample browser tests passed. The sample passed 57 data checks. First-load JavaScript was 108.1 KB gzip. |
| Full release | `corepack pnpm e2e:full` passed all eight tests. The unthrottled map painted in 94 ms and names were ready in 137 ms. With the suite’s slow-4G settings and the local Worker serving uncompressed bytes, the figures were 6,241 ms and 23,504 ms. Actual hosted transfer and timing still need a deployment. |
| Rendering | 20,324 instances in one draw call on a local M3 Pro GPU, 1440 × 900 CSS pixels at 2×. Over 120 frames the median render time was 3.6 ms and the median interval was 16.7 ms. |
| Visual review | Compared [desktop](visuals/atlas-reading/desktop.webp) and [phone](visuals/atlas-reading/phone.webp) before and after at fit in both themes. Visible names went from 61 to 14 on desktop and 14 to six on phone. The group table still includes all 135. The TP53 pin and inspector identified the same protein. |
| Phone fit on Linux | The first push’s two CI browser jobs measured a 379.67 px sample canvas on a 375 × 812 viewport. The requirement is over 406 px. The lead reproduced that exact size using two wider fonts, with the name index both held and ready. After moving the species name and shortening two lines of copy, the sample measured 431.83 px with the wider fonts and 447.50 px with the default local font. The full sample notice was visible throughout. The new browser regression keeps the original minimum and exercises delayed names. [Worker report](reports/atlas-phone-fit.md) |
| Interaction | In a separate browser script, used the search shortcut and arrows through the last visible result, tapped titin, checked its missing-position reason, folded and reopened the details, reloaded TP53 and used Back. Checked 360, 375, 600, 768, 1440 and 2560 pixel layouts. No horizontal page overflow or browser errors in the tested views. |
| Accessibility | WCAG A/AA automated checks returned zero violations in the tested full-release states, including mobile titin in both themes and a direct protein link without WebGL. The old light palette depended on an outline that disappears at small radii. The first test failed on a 1.78:1 receptor colour. After adjustment, all ten opaque swatches clear 3:1 on each theme’s map and legend surfaces. The colour-vision distance checks also passed. Screen-reader sessions with people remain open. |
| Failure handling | Changed one byte of the full groups response without changing its length. The app refused the damaged release. Returned a temporary failure for the name index while opening a TP53 link. The map stayed up with 20,324 points, and Retry fetched the index and restored TP53. |

### Lead takeover, 2026-11-30

- Verified local and remote `v2` at `9dfcaa9`. Repeated `corepack pnpm check:all`. All 344 TypeScript, 220 Python and 45 browser tests passed. The offline sample passed 57 data checks. First-load JS was 107.9 KB gzip.
- Rebuilt the full release from the locked downloads with an empty stage cache. The build printed 57 checks passed and 0 failed in 59.8 seconds. Recursive byte comparisons matched both the earlier table output and all six atlas files. An independent binary decode and JSON join confirmed 20,429 rows, 20,324 placed, exactly 105 missing rows with the right accession and a reason, 135 groups, 127 named. All five data-file hashes and sizes matched the manifest.
- Ran the full app through the local Worker. At 1440 × 900 and 375 × 812, in light and dark, the canvas drew 20,324 instances in one call. The phone started with 14 simultaneous group names and a panel covering nearly half the height. Desktop started with 61 group labels. TP53 search, focus, reload and Back worked on both sizes. These are local observations.
- Work orders under `docs/build/briefs/` cover the map marks (GPT-6.2 Sol, medium), the reading layout (GPT-6.2 Astra, high), and an independent direction review (GPT-6.2 Sol, medium). Each worker used a separate v2 clone. Decision 14 moves a local sourced walkthrough ahead of broader data and renderer work.

### 2E, verified 2026-11-29

Run by the orchestrator in a fresh clone of `v2`, first at `3c9f8d1` and again at `98ca675` after the fixes below, separately from the build session's own runs.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0 at `98ca675`. 344 TypeScript tests, 220 Python tests, 45 browser tests; 57 of 57 data checks; first-load JavaScript 107.9 KB |
| The hand-placed sample is gone | No reader or writer of `release/0`, `points/0` or `protein-index/0` remains; the app refuses those formats |
| The data files | My own full build's five data files are byte-identical to step 2D's. Only the manifest differs, by the code fingerprint, because Forge files were removed |
| Browser tests on the whole proteome (`e2e:full`, local only) | 8 passed, twice. 20,324 points in 1 draw call. Map painted 94 ms after navigation and names ready at 124 ms on the second run; my first run was several times slower because another program was using the processor |
| Frame time on the real GPU, 20,324 points, 1440 by 900 at 2x | Median frame 16.7 ms, which is the display's refresh; 5.3 ms of it drawing and waiting for the GPU. The build session measured 6.8 ms |
| **Is each protein where the data says, under its own name?** Forty proteins (the first row, the last row, TP53 and 37 at random) focused by address in a browser | All forty land at the same offset from the centre of the canvas, to a hundredth of a pixel, under the gene symbol the index gives that row; hovering that spot names the same protein, forty of forty |
| **Does the page say only what the release says?** Every list open, the text compared with the release files by my own script | The legend's ten counts equal my own count from the points file and sum to 20,324; all 105 unplaced proteins are listed, each with its reason sentence; 135 groups, 8 of them shown as having no name; all four limit sentences; 53% from the manifest's 0.532; no class, reason or term identifier anywhere on screen |
| Fourteen addresses | TP53 is focused. Titin is "not on the map", with the release's reason, and the camera stays. A gene's second protein (ARF, from CDKN2A) offers its placed partner. Lower case, a trailing space, a gene symbol, a GO identifier, an empty value and markup are each refused in plain words; the markup is shown as text and runs nothing |
| What I saw | The whole map at 1440 by 900 in both themes and at 375 by 812: recognisable families under their names (olfactory receptors, keratins, zinc fingers, T cell receptors), the trust panel, the legend. The light theme is heavy at the whole-map zoom and a phone shows a dense blob, as the report says; both belong to Phases 3 and 4 |
| **Twelve faults of my own**, none of them among the build session's ten | Ten caught at the first attempt: all five in the cross-checks between files, each by its own test, and five of seven in the page and the engine (a legend that counts unplaced proteins, names that never arrive leaving no message, the sources left off, the sample notice hidden, a protein without a position sending the camera to the origin). The two that passed are the first finding below |
| CI on GitHub | 17 checks passing, none failing, 3 skipped as designed, for `98ca675` |

**What verification found, all fixed by the build session in `a433fc4..f3b87ca` and checked again by me:**

1. Two numbers could be typed into the page without any test noticing: the share of neighbours kept, because the sample and the full release carry the same figure, and the opening counts, because the browser tests run on the sample whose counts I had typed. The session added tests that show the page a release unlike any real one. I replayed both faults and a third; all three now fail.
2. The find box did not put a protein first when its whole name was the query: "insulin" listed INS fifth. It now lists INS, HTT (huntingtin), LEP (leptin) and RHO (rhodopsin) first.
3. In a tab that was in the background when it opened, names never loaded until the tab was shown, so a shared link was not ready when its reader arrived. A hidden page now loads them at once.
4. Three type casts that stepped around the accession type are gone, and two wordings were corrected. One was instructive: the test for "not in this release" used P99999, which is human cytochrome c and is in the full release.

Not verified by me: the search timing (2.4 ms at the 95th percentile, the build session's figure) and the colour-vision numbers behind the palette, which I read but did not recompute.

### 2D, verified 2026-11-29

Run by the orchestrator in a fresh clone of `v2` at `600be83`, separately from the build session's own run. Every recomputation below used the release files and UniProt's own embeddings file, with code that shares nothing with the Forge.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0. 265 TypeScript tests, 246 Python tests, 20 browser tests; the sample profile built offline with 57 of 57 data checks passing; first-load JavaScript 99.6 KB |
| A full build of my own | 20,429 proteins, 57 of 57 checks, 60.7 s, 2.04 GB peak |
| **Reproducibility across machines** | All six files of my macOS `atlas-full` are byte-identical to the artifact GitHub's Linux runner produced in run 46341880810, and their hashes are the ones in the report |
| The points file, decoded by my own reader | 20,429 rows in 183,877 bytes (16 + 9 per row); exactly 105 rows with no position; none half-placed, none infinite. The rows without a position are exactly the 105 in the unplaced list and exactly the rows without a search vector; titin, mucin-16 and mucin-3B are among them. None of the 105 has a vector in UniProt's file |
| **Cost of compression**, recomputed on 2,000 random proteins against exact cosine neighbours on the original 1,024 values | 0.9245 of the ten nearest kept by the one-byte vectors. The report says 0.9233 over all proteins |
| **Neighbours kept on the map**, same 2,000 | 0.5407. The report says 0.5320 over all |
| **Function transfer, molecular function**, re-implemented from the protocol's description | 10,641 proteins and 4,149 terms; F-max 0.344 at precision 0.364, recall 0.326, threshold 0.21; naive baseline 0.091. Every figure equals the report's |
| **Label statistics**, recomputed from the published counts with my own hypergeometric tail and Benjamini-Hochberg | 100,219 tests; every p-value agrees to within one part in ten billion; every q-value agrees exactly; 13,085 significant; 127 of 135 groups labelled (68 keyword, 38 family, 21 GO); 2,401 proteins in the eight unlabelled groups. All equal the report's |
| Four rows of the family table, recomputed from the tables | Olfactory receptors, protein kinases, C2H2 zinc fingers and histones: counts, number of groups, largest group and its share all equal the report's. One rounding slip in the report: the zinc-finger group's purity is 358 of 383, which is 93%, not 94% |
| The visitor page `docs/data/reading-the-map.md`, read against the numbers | Accurate. "About two thirds of that advantage comes from close relatives" is 66% for molecular function and 63% for biological process; "about half of the ten closest neighbours" is 0.53 |
| **Five faults of my own**, none of them tried by the build session | All caught. One changed bit in the pinned map: the build stops before any stage runs. A protein without an embedding given a made-up position, which is version 1's failure: the check "placed exactly when embedded" fails and no release is written. Unplaced proteins written at the origin, the index of names in a different order from the points, and "not classified" merged into "other": each fails a test |
| CI on GitHub | 17 checks passing, none failing, 3 skipped as designed, for `600be83` |

What the faults showed: the last three are caught by tests that run on the sample, and not by the build. The build checks its tables and never reads back the release files it writes, so a writer fault that appeared only on the full data would pass. Reading the release back belongs in step 2F and is in the follow-ups.

Judgements in this step that are documented but are not mine to settle: the colour rule (ten classes from UniProt keywords), the rule that a label must be carried by a fifth of its group, and the group granularity (135 groups, chosen for readability). All three wait for a biologist.

### 2A, verified 2026-11-25

Run by the orchestrator in a fresh clone of `v2` at `aad602c`, separately from the build session's own run.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0. 265 TypeScript tests, 201 Python tests, 20 browser tests; the sample profile built offline with 43 of 43 data checks passing |
| A full build of my own, from an empty stage cache | 20,429 proteins, 43 of 43 checks, 54.5 s, 1.56 GB peak |
| **Reproducibility across machines** | All 16 files of my macOS build are byte-identical to the build session's, and to the artifact GitHub's Linux runner produced in run 45701288965 |
| **Five proteins compared field by field with UniProt's JSON API**, a different serialisation from the XML the pipeline parses | 60 of 60 fields agree: length, mass, gene symbol, genes encoding it, sequence hash, annotation score, and counts of GO annotations, keywords, variants, domains, modified residues and all features. The five were TP53, BRCA2, titin, the 2-residue TRDD1 and histone H4 (14 genes) |
| Four corruptions of the input data that the build session had not tried | All caught by the check written for them: a human protein relabelled as mouse, a malformed GO identifier, an entry shipped twice, a variant whose stated original residue is not in the sequence |
| The two licences, read directly | UniProt's page states CC BY 4.0; HGNC's states CC0 |
| CI on GitHub | 17 checks passing, none failing, 3 skipped as designed |

A note on my own method: my first run of the four corruptions reported "all checks passed", which would have meant the checks were useless. The fault was in my test setup, which built from an untouched copy. Four passes on corrupted data was implausible, so I looked, fixed the setup, and all four were then caught. A passing result is not evidence until the test has been seen to fail.

### 1C, verified 2026-11-25

Run by the orchestrator in a fresh clone of `v2` at `aa133b8`, separately from the build session's own run.

| Check | Result |
|---|---|
| Install, then `corepack pnpm check:all` | Exit 0. 265 TypeScript tests, 116 Python tests, 20 browser tests; first-load JavaScript 99.6 KB |
| The release route, probed on a live local server | A 16-byte range and an 8-byte suffix range match the file on disk; a range past the end is `416`; the manifest is `no-cache` and the hashed file `immutable`; a matching `If-None-Match` is `304`; seven climbing or malformed paths are each a JSON `404`; `POST` is `405` |
| Six mutations the build session had not tried | All caught: suffix ranges returning the wrong end (2 tests failed), never answering `304` (2), accepting any method (1), capital letters in names (1), overwriting a hashed file that differs (1), accepting the wrong manifest after a deploy (1) |
| OpenTofu | `fmt -check` clean; both modules validate; a deliberately broken resource fails validation |
| Workflows, read line by line | Secrets reach shells only through environment variables; previews use `pull_request`; only the comment job can write to a pull request; every action is pinned to a commit |
| CI on GitHub | 17 checks passing, none failing, 3 skipped (deploy, preview, comment) as designed |
| The runbook | Read in full. One sentence corrected: it said the orchestrator merges into `main`; nothing is merged there without the owner |

Not verifiable without an account: the deploy itself, and whether the two token permission sets in the runbook are sufficient.

### 1B, verified 2026-11-25

Fresh clone at `7e7db18`: `check:all` exit 0 (131 TypeScript, 81 Python, 11 browser tests); two builds of the sample release byte-identical and matching the reported hashes; five further mutations all caught; the app checked by hand at 1,440 and 375 pixels in both themes; CI green.

### 1A, verified 2026-11-25

Fresh clone at `9b234d1`: install and both check suites exit 0; `actionlint` clean; four further mutations all caught; `LICENSE` identical to apache.org; one local folder path removed from the report before the first push.

## Measured so far

| What | Value | Where |
|---|---|---|
| First-load JavaScript for the shell | 107.9 KB gzip, against a 150 KB budget (99.6 KB before the atlas panel) | 2E report and my own run |
| Engine chunk (three.js and the atlas) | 133.2 KB gzip | 2E report |
| Worker bundle | 20.05 KiB gzip | 1C report |
| The real map, 20,324 points | 1 draw call; frame time capped at the display's 16.7 ms; 5.3 to 6.8 ms draw plus GPU wait | 2E report and my own run. Points, not ribbons |
| First paint of the whole proteome, served locally | Map painted in about 0.1 s and names ready 30 ms later. On a simulated slow 4G line 6.0 s and 23 s, uncompressed; the first paint downloads 411 KB when compressed | 2E report; local figures repeated by me. The deployed figures will differ |
| The page with the whole proteome loaded | 233 DOM nodes; 1,684 with the groups table and the unplaced list open | 2E report and my own count |
| Lighthouse in CI, under software rendering | Performance 72 to 75; accessibility 100; best practices 100; SEO 91 | 2E report. It was 74 to 79 for the skeleton; 85 to 87 on a real GPU then |

| Full build of the UniProt tables | 20,429 proteins, 14 tables, 54.6 MB; 54.5 s and 1.56 GB peak on this machine; 87 to 95 s on a free GitHub runner, downloads included | 2A report and my own run |
| Full build with the map | 21 tables, 62.3 MB, 57 data checks; 60.7 s and 2.04 GB peak on this machine | 2D report and my own run |
| The atlas release for the whole proteome | Points 183,877 bytes (160,631 gzipped); index of names 3,248,445 (518,646 gzipped); search vectors 5,232,396; groups 131,739; unplaced list 28,538; manifest 19,065 | 2D report; sizes and hashes confirmed |
| The similarity map | 20,324 of 20,429 proteins placed; 0.53 of ten nearest neighbours kept; 135 groups, 127 labelled | 2D report; recomputed |

## What step 2D established

Verified by the orchestrator on 2026-11-29 unless marked otherwise.

- **105 reviewed proteins have no UniProt embedding, not 3.** Three are over 12,000 residues; 102 are outside UniProt's one-protein-per-gene set, most of them a gene's second protein. They are not placed on the similarity map, and each is listed with its reason. The plan's figure was wrong.
- **The map is t-SNE, not UMAP.** On these vectors t-SNE at perplexity 50 kept neighbourhoods better than the UMAP settings tried (the build session's comparison table; I checked the chosen map, not the alternatives). The plan assumed UMAP.
- **The map keeps about half of each protein's ten nearest neighbours.** It is a picture of neighbourhoods and nothing more; distances between far-apart groups mean nothing, and the app must say so.
- **Search vectors:** 256 values at one byte each keep 92% of each protein's ten nearest neighbours, in 5.2 MB.
- **Neighbours do carry function.** Guessing a protein's molecular function from its ten nearest neighbours scores 0.344 against 0.091 for a guess that ignores the protein; 0.224 against 0.047 for biological process; 0.524 against 0.322 for cell location. About two thirds of the advantage comes from members of the same family (0.177 for molecular function when they are excluded; that figure is the build session's). This is a sanity check on the map, not a claim to predict function, and it is not comparable with CAFA results.
- **A layout computed with floating-point libraries is not identical across machines, so it is pinned.** It is computed once by an explicit command, committed with its provenance, and only read by the build (decision record 12). The build refuses a pinned map that does not match the vectors it was computed from.
- **The whole proteome's points are 183,877 bytes**, inside the 200 KB first-paint target.

## Follow-ups noted during verification

Small, none blocking. Each belongs to the step named.

| What | When |
|---|---|
| The release route sets `Content-Length` from the first bucket read; if the manifest is replaced between its two reads the length can be one version stale. Take it from the second read. | The step that publishes the full atlas (`PROJECT.md`, section 4), when the route is next touched |
| The upload command reads a whole object to learn whether it exists. Move to R2's S3 `HEAD` before uploading gigabytes. | The step that publishes the full atlas (`PROJECT.md`, section 4) |
| Preview releases under `pr-<number>/` are never cleaned up. Add a lifecycle rule. | The step that publishes the full atlas (`PROJECT.md`, section 4) |
| Cache hashed release files with the Workers Cache API. | Phase 10 |
| Recheck the colours with readers who have colour-vision differences. The updated palette passed the simulated checks in the atlas reading milestone. | Phase 4 reader sessions |
| The proposed mapping from UniProt's 23 evidence codes to measured, curated and predicted needs a biologist's review (`docs/data/dictionary.md`, last section). | Before launch |
| When UniProt publishes its next release, the full build stops until the lock is refreshed. That is by design; the sample build and CI are unaffected. | When it happens |
| 152 proteins have no AlphaFold DB link in UniProt, titin among them. Step 2B must not assume one model per protein. | 2B |
| Join Open Targets on the crosswalk's Ensembl gene, never on UniProt's raw cross-references, which include alternative-haplotype genes. | 2C |
| The build never reads back the atlas files it writes; three writer faults were caught only by tests on the sample. Decode the written release and compare it with the tables as a build check. | 2F |
| The release has no field saying which kind each index value is (curated, predicted), no plain sentence for the layout method, and no short name per source, so the app types those words itself. Put them in the release. | 2F |
| Locally nothing is compressed: the index of names is 3.2 MB as served and 519 KB gzipped. Check `Content-Encoding` on the deployed `/release/` route, and store or serve compressed if it is not. | The step that publishes the full atlas (`PROJECT.md`, section 4) |
| The sample has no protein whose gene has a second, placed protein, and no label q-value stored as 0, so CI never shows either in a browser. Add both to the sample's selection rule. | 2F, when the sample is next selected |
| Find ranks only exact matches well: "p53" lists TP53 second, "actin" and "keratin" list by accession. Three groups are named "Signal". Extend evidence styling to future release fields as they become available. | Phase 4 |
| There is no command to drop a focus (Back does it), and no skip link to the map. | Phase 5 |
| The 105 unplaced proteins could be embedded from UniProt's Swiss-Prot embeddings file (1.3 GB), or by running the model. Until then they stay unplaced and say why. | Phase 8, or earlier if the download fits the owner's allowance |
| The function-transfer score does not propagate annotations up the GO hierarchy, so it is not comparable with CAFA. Pin the ontology and report it the standard way. | Phase 8 |
| Two slips in reports, neither affecting data: 2D's family table gives the zinc-finger group's purity as 94% where it is 93%, and 2A counts 15 tables where the release had 14 (21 now). | When a report is next touched |

## Log

- **2026-11-25.** Plan written. Branch `v2` created from `main` at `33b521e`. Tag `v1.0.0` and branch `legacy` created at the same commit. Working agreement and this file added. Step 1A started.
- **2026-11-25.** Step 1A reported done (17 commits) and was verified. `v2` pushed and draft pull request 5 opened. Step 1B started.
- **2026-11-25.** Step 1B reported done (16 commits) and was verified. Step 1C started.
- **2026-11-25.** Step 1C reported done (16 commits) and was verified. Phase 1 is built; its first deployment waits on the owner. Phase 2 split into five steps; step 2A started.
- **2026-11-25.** Step 2A reported done (13 commits) and was verified, including byte-identical builds on two operating systems. Steps reordered: 2D and 2E need only small downloads and go next; 2B and 2C wait for the owner's permission to download several gigabytes. Step 2D started.
- **2026-11-25.** The owner cleared the large downloads; the AlphaFold DB archive download was started in the background. Later the same day the owner paused all work. Step 2D was stopped about three quarters through and wrote a handoff note; the download was stopped at 7%; the working tree was saved to a local backup ref. Nothing was pushed after `a76d563`.
- **2026-11-29.** The owner said to continue. Nothing had changed during the pause: `v2` still 17 commits ahead of `origin`, the seven in-progress files and the partial download intact, no Cloudflare secrets set. Step 2D resumed from its handoff note and the archive download restarted.
- **2026-11-29.** Step 2D reported done (22 commits) and was verified: the full atlas is byte-identical on two operating systems, the headline numbers were recomputed independently, and five further faults were all caught. Step 2E started. The AlphaFold DB archive is still downloading in the background, about a fifth done; its server is slow, and it is not needed until step 2B.
- **2026-11-29.** Step 2E reported done (12 commits). Verification passed on the substance and found five small things, which the build session fixed in four more commits; verified again and closed. The app now draws the real proteome: 20,324 of 20,429 proteins, the other 105 listed with their reasons. Work order 2B written.
- **2026-11-29.** The owner paused all work to hand the project to another agent, and asked for one source of truth that any agent can start from. Step 2B was stopped about fifteen minutes in, during design; its worker wrote `reports/phase-2b-paused.md`, and its three unfinished, untested modules were saved as `wip/phase-2b-structures.patch` and taken out of the tree, because they do not pass lint or the type check as left. The local development server was stopped. No scheduled job existed. The AlphaFold DB archive finished downloading at the pause: 5,177,506,304 bytes, SHA-256 `1de6f3d7df0373be7d49e61cb4a9eb501b0a2216aeec262471812fac9faeeaa6`, 47,172 members listing cleanly to the end. By file name, 20,288 of the 20,429 reviewed proteins have a model in it, 141 do not, and 215 come as fragments (titin as 166); 262 of the archive's proteins are not reviewed entries. Step 2A had expected 152 without a model, from UniProt's cross-references. Nothing in the archive has been opened or compared with a sequence. `PROJECT.md` and `AGENTS.md` were added as the agent-neutral entry points, with starting prompts in `prompts/` and a work-order template in `briefs/`; the current state, the owner's permissions and what waits on the owner moved from this file to `PROJECT.md`. The owner also asked that the interface be given more weight: clean, fast, modern.
- **2026-11-29.** At the owner's request the outgoing lead opened the project in the owner's Codex app and started a new lead there on GPT-6.2 Astra, with the prompt in `prompts/lead.md`. From this entry on, the ledger is the new lead's to keep, or to replace with a better way of recording its checks.
- **2026-11-30.** New lead verified the handoff, rebuilt the full release, integrated and checked the first atlas reading milestone. Decision 14 brings one locally replayable, sourced walkthrough forward. Section 4 of `PROJECT.md` carries the plan.
