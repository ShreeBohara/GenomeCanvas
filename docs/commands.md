# Commands

The full list. The few needed every day are in [`AGENTS.md`](../AGENTS.md).

Run from the repository root. pnpm only through corepack; never `corepack enable`. Set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` in non-interactive shells.

- Install: `corepack pnpm install --frozen-lockfile`, and `uv sync --frozen` inside `forge/`. Chromium for the end-to-end tests, once: `corepack pnpm e2e:install`.
- Run it: `corepack pnpm dev` builds `atlas-sample` (200 real proteins, offline), loads it into wrangler's local R2, and serves the app and its Worker on port 5173. `corepack pnpm dev:full` does the same with `atlas-full`, the whole proteome. The browser reads the release through the Worker's `/release/` route, from `/release/atlas-sample/` unless `VITE_RELEASE_BASE_URL` says otherwise.
- With the app running, `curl -s --range 0-1535 http://localhost:5173/p/P38398` shows the first bytes of BRCA1's shared-link preview. The Worker gets the protein name and edition from the release in its bucket.
- Everything, both languages and the browser tests: `corepack pnpm check:all`.
- TypeScript: `corepack pnpm check` runs `lint`, `format:check`, `typecheck`, `test`, `build` and `budget`, each also a script of its own. `corepack pnpm format` rewrites files.
- Python: `corepack pnpm check:py` runs ruff (lint and format check), mypy, pytest and the ledger check in `forge/`. Single tools: `uv run ruff check .`, `uv run mypy`, `uv run pytest` inside `forge/`.
- The app's release: `corepack pnpm forge:sample` builds `atlas-sample` into `build/release/atlas-sample/` (ignored by git); `corepack pnpm release:local` loads it into wrangler's local R2 (`apps/web/.wrangler/state`) as release `atlas-sample`. `corepack pnpm release:local:full` loads a built `atlas-full`. The app reads `release/1` only; `release/0` and `forge.skeleton` are gone.
- Upload a release: `corepack pnpm --filter @genomecanvas/web run release:upload <folder> --release <name> (--local | --env staging|production)` prints the plan and changes nothing; `--apply` uploads, and with `--env` needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Sessions never run it with `--env` and `--apply`.
- Deploys: `corepack pnpm deploy:dry-run` packages staging and production without credentials. The environment is chosen at build time with `CLOUDFLARE_ENV`, not with `wrangler --env`. Real deploys happen only in `.github/workflows/deploy.yml`, once the owner has stored the secrets (`docs/runbooks/first-deploy.md`).
- OpenTofu: `infra/tofu.sh` runs it from the pinned container image (Docker, only for this): `infra/tofu.sh fmt -check -recursive`, `infra/tofu.sh -chdir=cloudflare init -backend=false -lockfile=readonly`, `infra/tofu.sh -chdir=cloudflare validate`. Never `plan` or `apply` against a real account.
- Lighthouse: with `vite preview` serving on port 4173, `node run.mjs` inside `tools/lighthouse/` (its own lockfile: `corepack pnpm --dir tools/lighthouse install --frozen-lockfile --ignore-workspace`).
- End to end: `corepack pnpm check:e2e` builds `atlas-sample` and the app, loads local R2, then runs Playwright against `vite preview`. `corepack pnpm e2e` alone reuses an existing build and local R2 (Playwright imports the packages' `dist`, so run `build` first after changing them). On the whole proteome, after `forge:full`: `corepack pnpm e2e:full` (tests in `apps/web/e2e-full/`; never part of `check:all` or CI; it leaves `dist` built for `atlas-full`, so `check:e2e` rebuilds).
- Two checkouts at once (separate worktrees): give each its own ports with `GC_DEV_PORT` (the dev server, default 5173) and `GC_PREVIEW_PORT` (`vite preview` and the browser tests, default 4173), for example `GC_DEV_PORT=5181 GC_PREVIEW_PORT=4181 corepack pnpm check:all`. Without them, a second checkout's browser tests would reuse the first one's server and test the wrong build. Within one checkout, run one server at a time: the dev server and `vite preview` share the Worker's local database in `apps/web/.wrangler`, and the second to start fails with "database is locked".
- Frame time on the real GPU: with `dev:full` running, `node scripts/measure.mjs [repeat] [frames] [url] [pixel ratio]` inside `apps/web/` (repeat 0, the default, draws the release as it is; the pixel ratio is the device's, 2 by default, and the drawing buffer it gets is printed beside it). The rest run inside `apps/web/` too. How often a click on a dot's centre chooses that dot, with `dev:full` running: `corepack pnpm exec tsx --conditions=source scripts/measure-picking.ts [url] [samples] [desktop|phone]`. Against a build served by `vite preview`: what the engine chunk costs to fetch and start, `node scripts/measure-engine-load.mjs <url> [runs]`, and what a drawing buffer of 1, 2 or 3 device pixels per CSS pixel costs and shows on a 3× phone, `corepack pnpm exec tsx --conditions=source scripts/measure-pixel-ratio.ts <url> [frames]` (needs `forge:full`). Search timing on the full data: `corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source scripts/measure-search.ts`. The palette's closest pairs under simulated colour-vision deficiency: `corepack pnpm --filter @genomecanvas/web exec tsx ../../packages/ui/scripts/palette-report.ts`.
- The frame's shared pieces in both themes: with `corepack pnpm dev` running, open `/dev/pieces`. The page exists only in development builds (`import.meta.env.DEV`, like the `?repeat` and `?measure` switches in `apps/web/src/dev-switches.ts`). Pictures of the map, the p53 page and the walkthrough at 1440 × 900 and 375 × 812 in both themes: `node scripts/capture-interface.mjs <local app URL> <folder>` inside `apps/web/`, with a server running; `--pieces` instead takes one picture of `/dev/pieces` from the dev server. The pieces by keyboard and by touch: `node scripts/check-pieces.mjs <dev server URL>` inside `apps/web/`, with `corepack pnpm dev` running; it prints one line per check and exits 1 if any fails.
- Licence ledger: `uv run python -m forge.ledger check` inside `forge/` (add `--today YYYY-MM-DD` to check against another date).
- The Forge, inside `forge/`: `uv run python -m forge build --profile sample --out ../build/tables/sample --atlas-out ../build/release/atlas-sample` builds the tables and the atlas release from the committed snapshots and pinned derived artifacts and never opens a connection; `--profile full --out ../build/tables/full --atlas-out ../build/release/atlas-full` builds every reviewed human protein, downloading what `downloads.lock.json` names once into `build/forge-cache/downloads/` (root scripts `forge:sample`, `forge:full`). `python -m forge lock verify` checks the snapshots against the lock; `python -m forge lock refresh uniprot|hgnc` pins newer upstream files (network; never part of a build); `python -m forge sample select --release <full release>` and `python -m forge sample cut` regenerate the sample, including the sample variants of the derived artifacts; `python -m forge dictionary` rewrites `docs/data/dictionary.md` (`--check` fails if stale). The full build runs on GitHub when a push to `v2` changes either lock or its workflow, and by hand with `gh workflow run 430851253 --ref v2` (by id: GitHub finds a workflow by file name only once it is on `main`).
- Pinned derived artifacts (decision record 12), inside `forge/`, needing the optional group (`uv sync --group analysis`) and a full table release: `uv run --group analysis python -m forge derive projection --tables ../build/tables/full` and `... derive map --tables ../build/tables/full` recompute and re-pin `forge/derived/` and `forge/derived.lock.json`; then `python -m forge sample cut`. Never part of a build or CI.
- Workflows: `actionlint` validates `.github/workflows/`.
- The normal Forge commands also build the structure tables, verified per-protein index blocks and the range-readable backbone file. For an independent check of a clean build, use `python3 tools/check_release_bytes.py sample` or `python3 tools/check_release_bytes.py full` from the repository root. The inventory covers every byte of both the table and atlas folders, including manifests. A reviewed new macOS build can update the corresponding inventory with `--record`. CI checks the Linux build against those recorded bytes.
- To compare all archived models in an edition with their original PDB coordinates and confidence, run `python3 tools/check_pdb_backbones.py <pinned-human-v6.tar> build/release/atlas-full` (or give the sample folder). The command needs Python 3.11 or newer and uses only the standard library. Individual supplemental models have their own source pins and [regeneration command](build/reports/structure-input.md).

## Check map shapes and protein reading

From the repository root with the full release built locally:

```sh
forge/.venv/bin/python tools/check_map_shape_release.py build/release/atlas-full
forge/.venv/bin/python tools/check_curated_release.py build/release/atlas-full build/tables/full
python3 tools/check_release_bytes.py full
```

The first command compares every retained vertex with the original model and measures the maximum projection error per chain. The second compares all fields of every per-protein record with the scientific tables. The third checks the complete inventory and first-frame file budget. Substitute `sample` for `full` to check the offline edition.

With `corepack pnpm dev:full` running, measure the native Mac GPU in a second terminal. The script uses local Chrome with Metal and prints the frame intervals, GPU-synchronised times, buffer sizes and draw calls. Run it while other builds are idle.

```sh
node apps/web/scripts/measure-map-shapes.mjs http://localhost:5173/ 360
```

For cold reading, run `corepack pnpm e2e:full` to prepare and check the full production build. Start `corepack pnpm --filter @genomecanvas/web exec vite preview --port 4174` and run the following against that local preview. The script discards its warm-up from the measured series by marking it explicitly.

```sh
node apps/web/scripts/measure-map-reading.mjs http://localhost:4174/
```
