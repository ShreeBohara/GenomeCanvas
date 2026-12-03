STATUS: DONE
3 of 3 exit criteria passed.

## Routing and the interactive page

The Worker uses the same release-base setting as the browser. It reads the site root through the static asset binding and adds the verified record head before the development scripts or the built entry point. A configuration pointing to a different origin gets an unavailable preview.

The development server on port 4195 returned HTTP 200 and its Vite entry point for p53. The health route still returned `{"status":"ok"}`. The built full-atlas preview on the same port returned HTTP 200 for O14763, with the title “Tumor necrosis factor receptor superfamily member 10B · O14763 · Full atlas · GenomeCanvas”. Its hashed entry script returned `text/javascript`. The shared mark returned `image/png`. The corresponding sample URL for O14763 returned HTTP 404.

The local staging and production packaging command `corepack pnpm deploy:dry-run` exited zero. Wrangler listed the static `ASSETS` binding and the environment’s own `RELEASES` bucket in both runs.

## Identity, edition and HTTP behavior

For the current sample p53 URL, `curl -I` returned HTTP 200, a length of 1,886 bytes and `Cache-Control: no-store` in development. A GET for `Range: bytes=0-1023` returned HTTP 206, a length of 1,024 bytes and `Content-Range: bytes 0-1023/1886`. That prefix contained the protein name, accession, current sample edition b52f02eab451, UniProt 2026_04, Open Graph image and Twitter summary card. Both social titles read “Sample atlas · Cellular tumor antigen p53 (P04637)”. The browser tab starts with the name.

On the built full atlas the current edition read 0db0aa8867bd. An explicit sample pin on the same host returned “Saved sample atlas edition b52f02eab451”, UniProt 2026_04 and the entire sample pin in both absolute record URLs.

A second local build used `VITE_RELEASE_BASE_URL=/release/pr-825/`. I published a test copy of the sample with an extra newline in its manifest into that isolated folder. Its independently hashed edition 04c489299d5d appeared on both current and saved links, with the same UniProt version as the original. A sample digest absent from that PR folder returned HTTP 404, an unavailable title, the built app script and no Open Graph record metadata.

## Checks

The focused command `corepack pnpm --filter @genomecanvas/web exec vitest run worker/protein-page.test.ts worker/release.test.ts` passed 40 tests. The seven new cases cover literal text and attributes, current and saved URLs, cross-origin configuration, ranges, HEAD, failure responses, stale validators and unsupported methods. Temporarily removing ampersand escaping caused the literal-title assertion to fail. Restoring it returned all seven cases to green. Web typechecking passed.

In Chromium, the built p53 record loaded at 375 × 812 and 1440 × 900 in both system color schemes. I viewed all four captures. The mobile title wrapped over two lines above the accession and release. The desktop retained the sequence and map columns. All four displayed the same full-atlas tab title as the raw response.
