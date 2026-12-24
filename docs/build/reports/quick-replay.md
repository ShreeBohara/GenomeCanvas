STATUS: DONE
3 of 3 exit criteria passed.

## Cold shared step

Measured the actual pinned titin step in the local production app and Worker. For each profile and version, used one fresh Chromium page at 375 × 812 in dark theme, with cache disabled, 150 ms CDP latency, 200,000 bytes/s down and 93,750 bytes/s up. Hashed the manifest received from the Worker before navigation. An observer marked the first render containing the titin heading, release reason and evidence control. The probe then opened the control and verified the link to the exact unplaced record. Map and name timings came from `gc:map-painted` and `gc:names-ready`.

| Production preview | Verified reading | First map paint | Names ready | Resource body bytes before reading |
| --- | ---: | ---: | ---: | ---: |
| Sample at `5dca117` | 5.707 s | 5.226 s | 5.695 s | 987,151 |
| Sample with reading-first scheduling | 3.134 s | 6.043 s | 3.124 s | 449,610 |
| Full at `5dca117` | 23.477 s | 6.136 s | 23.416 s | 4,520,574 |
| Full with reading-first scheduling and gzip | 6.868 s | 9.766 s | 6.844 s | 1,188,670 |

These are individual controlled runs, with resource body sizes excluding the navigation document and response headers. The sample met the five-second target. The full answer was 16.609 s earlier, while the map arrived later on direct links because the renderer used the connection after verification. The ordinary atlas continued to request its detail files after first paint. The manifest digests remained `b52f02eab45187de26627f9f6903c92f405dad59da478a2cae387bc888a8e0ac` (sample) and `0db0aa8867bda9d30f7e803de4d74df51a9b8246fa2a8431ebd949cf892dabae` (full).

To repeat, seed the local bucket with `corepack pnpm release:local` or `corepack pnpm release:local:full`. Build and serve using `corepack pnpm --filter @genomecanvas/web run build` and `corepack pnpm --filter @genomecanvas/web run preview`. Set `VITE_RELEASE_BASE_URL=/release/atlas-full/` on the build for the full profile. With those CDP conditions, navigate to `/?trail=p53-titin&step=titin&release=<digest>` and check when the titin heading, release reason and `Evidence and sources` control become available.

## Transfer and compatibility

Reading-first scheduling alone left the full answer at 20.840 s with the uncompressed preview responses. The full release's protein index and groups had 3,248,445 and 131,739 original bytes. The local uploader generated and read back 549,227 and 35,644 gzip bytes. The production-preview network trace recorded those actual transfer sizes. The sample remains below the upload cutoff.

The app requests `?encoding=gzip` only for eligible files when `DecompressionStream` is available. A prior Worker or a release with no gzip object supplies the original bytes. The client bounds inflation by the manifest size, then checks length and the original SHA-256 before parsing. Canonical links still use the raw URLs. Encoded responses have their own media type, byte length and ETag. The raw route honors a matching strong `If-Range` and sends the full raw response for another representation's ETag. The uploader verifies each new object before publishing the manifest and surfaces an error if a verified write cannot be read back. The explicit variant also preserves the smaller transfer through Vite's preview, whose proxy inflated an earlier HTTP `Content-Encoding` design before it reached the browser.

## Verification

- The new cold-link regression failed against `5dca117` with the engine held. The verified titin heading never appeared while the engine request was held.
- `corepack pnpm --filter @genomecanvas/web exec playwright test e2e/loading.spec.ts --workers=1`, using the isolated production preview port, returned **8 passed (6.9s)**. It covered the ordinary cold map order, evidence reachable before the blocked renderer, same-length evidence corruption, retry and failure recovery.
- Targeted Worker and uploader Vitest coverage returned **92 passed**. Query transfer Vitest coverage returned **4 passed**. Web TypeScript and Biome checks passed. Tests cover deterministic generation, retries with logically identical gzip bytes, a corrupt upload failing before the manifest, legacy and browser fallback, oversized output and wrong logical content.
- Independent Python HTTP checks against the production preview read both real compressed files, matched each inflated digest, and checked raw identity downloads, matching and mismatching `If-Range`, and encoded GET/HEAD headers. The timings apply to the local production preview.

The independent review reproduced a publication race in the mutable manifest at `/manifest.json` by giving the Worker an old HEAD result and a newer GET body. The added regression first failed on an old ETag paired with a new body. The Worker now handles mutable GETs with one snapshot and slices that same stream when asked for a range. The regression verifies the exact `200`, `206`, `304` and HEAD responses as the alias changes.
