STATUS: DONE
6/6 review checks passed after the recovery correction.

# Independent review of durable, faster reading

I used a separate `v2` checkout, an independently written Node HTTP probe and one Chromium instance with sequential fresh contexts. The production preview served a disposable local R2 bucket populated by the real publisher. I used the original built sample and full releases for expected bytes. The lead ran the publisher sequence and owns the full repository checks.

## Publisher and retention

The publisher ran A→B for both profiles using `corepack pnpm --filter @genomecanvas/web run release:upload <edition> --release <profile> --local --apply`. B changed the whitespace in the missing-position file and updated its hash and manifest. I computed both manifest digests from the built files and compared them to the responses. Each alias served B and each immutable manifest URL served the bytes of its own edition. Each archived A returned `200` with `public, max-age=31536000, immutable`, `304` for a matching weak `If-None-Match` on `HEAD`, and `206` with the exact requested bytes and total size. The aliases returned `no-cache` and an ETag distinct from A.

| Profile | Reviewed A SHA-256 | Updated B SHA-256 |
| --- | --- | --- |
| Sample | `b52f02eab45187de26627f9f6903c92f405dad59da478a2cae387bc888a8e0ac` | `54ab5f47eae754da2956685f48e049885e5f67e1de21ba2e390e540823384a69` |
| Full | `0db0aa8867bda9d30f7e803de4d74df51a9b8246fa2a8431ebd949cf892dabae` | `b8efc45faa24ef3c047ea4d7fb969ad06a95bddf1dfc704f36a5456286f10a22` |

A separate Worker probe simulated a publish between R2 reads. Before the correction, a request returned an 18,791-byte replacement with the previous 18,790-byte length and ETag. After `6417030`, the same probe returned matching bytes, length and ETag from one bucket read. A matching strong `If-Range` returned the correct slice and total, a stale one returned the complete replacement, and a matching `If-None-Match` returned `304`.

## Older and damaged releases

In fresh navigations I injected an archive `404` and the exact older alias, an archive `404` with the advanced alias, and a `200` archive containing valid JSON with a different SHA-256. The exact older alias restored the step. The other two cases refused the edition and suppressed the claim. The wrong archive made zero alias requests. After loading the older fallback, I let alias requests reach the real B again, then opened the cited manifest in a new tab and independently hashed the cited Blob. It still matched A exactly. The Blob URL was revoked after returning to the current atlas.

## Transfer validators and ranges

The full protein index was 3,248,445 raw bytes and 549,227 gzip bytes. Node's independent gunzip produced byte-identical data at the manifest SHA-256. `GET` and `HEAD` agreed on per-URL length and ETag. Each URL returned `304` only for its own variant's ETag. A raw range with the raw strong `If-Range` returned the exact `206` slice. The same range with a gzip or weak validator returned the complete raw `200`. The gzip transfer URL returned a complete gzip `200` when sent a range.

With a bucket stub and the real full protein index, an older bucket without a sidecar returned exact JSON with `no-cache`. After adding a sidecar, a conditional request using the fallback ETag received gzip `200` with a new strong ETag and immutable caching. In Chromium I also supplied the old raw response for the gzip URL, then a valid gzip stream whose decoded index had the same length but changed bytes. The old response displayed the verified step. The changed response suppressed the claim.

## Claims and cross-profile navigation

On 1440 × 900 desktop, a fresh full-A link loaded against a sample-B default without requesting the current alias. I separately read the full-A index and decoded its little-endian point file. The browser showed p53's 393 amino acids and coordinates `(-48.676, 47.948)`. The titin step displayed the exact missing-position reason from the full-A file. The manifest and source links matched the archived edition and its referenced paths.

I held the current alias during Return and held the archived manifest during Back. The browser showed the appropriate loading state. Sample notices and the previous answer did not flash under the wrong edition in the animation-frame log. Return reached the sample-B atlas and focused its search field. Back restored the archived titin step and Forward restored ordinary exploration.

## Phone reading and recovery

On a fresh 375 × 812 light phone context, with a disabled browser cache, 150 ms latency and 200,000 bytes/s down, the sample claim and open evidence were visible at **3,617 ms** from navigation with the graphics chunk deliberately held. No rendered map was required.

On a 375 × 812 dark phone context I returned an evidence `503`, delayed the retry and separately blocked the renderer download. The first failure and the held retry showed no claim. After the evidence-specific retry both steps and the sources worked while the map remained unavailable. The final document width was 375 pixels.

## Recovery correction

The initial failed-renderer and failed-evidence combination showed two buttons named ‘Try again’. One retried the protein evidence and one reloaded the page. The renderer message also said the map's data did not arrive even though its points had already verified. On the refreshed integrated preview I found exactly one **Retry evidence** and one **Reload page**. The separate graphics alert said the graphics needed to draw the map did not load. Pressing Enter on the evidence action retried only the evidence, preserved the document and revealed the verified answer. Reload made a fresh navigation. The verified text remained usable after that reload with graphics still unavailable.

The final preview also passed the archive and transfer HTTP probes again. The lead found that adding a storage-only filename to Forge changed its release fingerprint. After the archive rule moved to the publisher, I independently hashed the rebuilt canonical manifests and confirmed both exact A digests above. Forge’s release-name file matched the pre-change version.
