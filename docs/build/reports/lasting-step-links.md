STATUS: DONE
3 of 3 exit criteria passed.

Both reviewed walkthroughs reopened their original evidence in fresh browsers after real local uploads advanced both atlas aliases. Returning from the linked full edition opened the configured sample. A separate full-default run returned from the linked sample to all 20,429 proteins.

## Publication

The uploader now writes the data, then the exact manifest under its complete SHA-256, then the mutable alias. It verifies existing immutable objects and reads back new ones. Each initial local upload printed `7 written, 0 already there`. A later upload that changed only the formatting of the missing-position file and its manifest printed `3 written, 4 already there`. A repeated identical upload printed `1 written, 6 already there`. Tests interrupted the archive write and inserted incorrect bytes at its object key. Both failures preserved the previous alias. A successful retry preserved both editions and shared unchanged data.

Retention starts when the original edition is uploaded with the new uploader, and requires keeping its objects. A pre-retention source whose alias still matches can serve the walkthrough. Its evidence link opens a browser-local snapshot of the verified bytes, which remains exact if the alias changes while the page is open. A shared step can outlive that alias only when its edition has been retained.

## Reader checks

- The linked edition selects its permitted profile from an append-only registry of reviewed digests. An unknown pin supplies no storage path. Manifest bytes are checked before parsing. A present but substituted archive is refused even when the alias is available. All existing file and row consistency checks still run.
- Verified fresh browser contexts at 375 × 812 and 1440 × 900 in light and dark for both editions. The visible edition label, titin reason, exact manifest link, earlier missing-position file, exit to the current atlas, Back and p53 all passed. The sample and full archives returned their original bytes, immutable caching, quoted ETags, exact 206 responses for bytes 3–11 and empty 304 responses for their ETags.
- Separate browser probes rejected missing archived evidence after alias advancement, substituted archived bytes, a missing data file and same-length corrupted data. Each left an exit to ordinary exploration. A pre-retention alias with matching bytes passed, and its citation retained the original bytes after alias advancement.
- A keyboard selection of a confirmed full-only protein from the linked full map stayed in the walkthrough on a sample-default app. “Search the current atlas” opened the sample with focus in its search field. The reverse profile switch restored the full search field. A selection in an older edition of the same profile checked the current digest and kept the reader in the step. In a matching edition the same interaction produced the ordinary focus address.
- Entering a step from an already-verified matching atlas kept its canvas. The release request trace contained only the archived manifest. A cold link still verified and loaded its own data. The ordinary alias fetched on exit.

Workspace TypeScript checks passed. Vitest passed 112 protocol, 75 query and 121 web tests. The shared Python filename vectors passed all 36 tests, and Ruff passed. The retained-edition browser spec passed four tests for each real profile with one worker. An initial full keyboard probe used pointer-mode focus and received no centre announcement. It passed after entering keyboard modality and waiting for a rendered frame. The lead runs the combined build and release gates.

## Reproduce two real uploads

Use a disposable local checkout with both built releases in `build/release`, workspace dependencies installed and Chromium available. These commands use local Wrangler state. Run the preview with the ordinary sample default. The regular sample suite also runs the browser regression with a test-controlled alias.

```sh
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
corepack pnpm run build
corepack pnpm release:local
corepack pnpm release:local:full
mkdir -p build/retention
for profile in atlas-sample atlas-full; do
  node apps/web/scripts/release-upload/later-edition.mjs \
    "build/release/$profile" "build/retention/$profile"
  corepack pnpm --filter @genomecanvas/web run release:upload \
    "../../build/retention/$profile" --release "$profile" --local --apply
done
for profile in atlas-sample atlas-full; do
  GC_RETAINED_PROFILE="$profile" corepack pnpm --filter @genomecanvas/web \
    exec playwright test e2e/retained-edition.spec.ts --workers=1
done
```

The committed comparison generator changes whitespace in the missing-position file, updates its content-addressed reference, and preserves all biological values. With the reviewed inputs, the sample comparison manifest hashes to `bbabf93112925edcb0df51099abfdd83f3c7a2e7d7f43d66b06cf995177d3809` and the full comparison to `5e6d76fc64f4fbb1311e4c1a1f79a17d5bc47f62832861a27a16bf3e78676e06`. These are comparison fixtures. The registry still authorizes only the two reviewed editions.
