# GenomeCanvas

**GenomeCanvas is a free, open atlas of the human proteome in which any question
becomes a replayable, sourced walkthrough, made by you, by the Guide, or by
another assistant.** It will cover all 20,429 reviewed human proteins, each drawn
as its real backbone, with every value labelled as measured, curated, predicted or
generated, and every source and licence recorded.

**Working on this repository, as a person or as an agent? Start with [`PROJECT.md`](PROJECT.md):** where the project stands, what comes next and how the work is run. The rules and commands are in [`AGENTS.md`](AGENTS.md).

## Status

GenomeCanvas 2.0 is being rebuilt from scratch on this branch, `v2`. The app
draws the real human proteome on a similarity map: every reviewed human protein
that has a ProtT5 embedding (20,324 of 20,429), in one instanced draw call,
served with its API by one Cloudflare Worker that reads the release from an R2
bucket with byte ranges and caching. Locally that bucket is wrangler's own. A
reader can find any protein by gene symbol, accession or name, focus it (the
focus is in the address, so any state is a link), see where each value comes
from and how far to trust it, and read why the 105 proteins without a position
are not on the map. **Open protein page** shows how a selected protein’s length
compares with all records in that edition. **Link to this edition** gives you
an address for the exact release you’re reading. Try [BRCA1 in the local app](http://localhost:5173/p/P38398).

The protein page shows a rotatable, confidence-coloured AlphaFold DB backbone and a text summary. The full edition has 20,169 proteins with a single prediction and 214 with independently predicted fragments. The other 46 pages explain the missing evidence. The sources describe older sequences for 42 proteins. The page identifies those differences. [Explore p53 locally](http://localhost:5173/p/P04637) · [Structure evidence and file format](docs/formats/backbones-1.md)

The cloud resources are described in OpenTofu, and deploys
and pull request previews are wired up and wait only for the owner's Cloudflare
account ([`docs/runbooks/first-deploy.md`](docs/runbooks/first-deploy.md)).
**Nothing is deployed yet**, and a deployment would show the 200-protein sample
of the atlas, with its notice, until the full atlas is published.

The data pipeline, the Forge, now builds real tables: every reviewed human
protein in UniProt release 2026_04 (20,429 of them) as checked, documented
Parquet tables, with an identity crosswalk to Ensembl and HGNC. It also builds
the **atlas release**: every protein that UniProt publishes a ProtT5 embedding
for (20,324) placed on a similarity map, with compact vectors for search,
labelled groups and a colour class, and the 105 it cannot place listed with
the reason. How far the map can be trusted is measured and published with it
([`docs/data/reading-the-map.md`](docs/data/reading-the-map.md)). The tables are described in
[`docs/data/dictionary.md`](docs/data/dictionary.md). Version 1
(Next.js and FastAPI) is frozen at tag `v1.0.0` and kept runnable on branch
`legacy`.

## Quickstart

You need Node 20.19 or later (CI uses Node 24, see `.node-version`) with corepack,
which ships with Node up to version 24, and [uv](https://docs.astral.sh/uv/)
0.11.29 or later. pnpm is used through corepack; nothing is installed globally.

```bash
corepack pnpm install --frozen-lockfile
(cd forge && uv sync --frozen)
corepack pnpm dev
```

`corepack pnpm dev` builds the 200-protein sample of the atlas (`atlas-sample`,
offline, in seconds), loads it into wrangler's local R2,
and serves the app and its Worker at http://localhost:5173. The first `corepack pnpm` downloads pnpm and may ask for
confirmation; set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` to skip that. The end-to-end
tests need Chromium once: `corepack pnpm e2e:install`.

| Command | What it does |
|---|---|
| `corepack pnpm dev` | Build `atlas-sample`, load it into local R2, then serve the app and the Worker with live reload |
| `corepack pnpm dev:full` | The same with `atlas-full`, the whole proteome: builds it (downloading about 250 MB once if the cache is empty), loads it into local R2 and serves the app reading it |
| `corepack pnpm release:local` | Load the built `atlas-sample` into wrangler's local R2 |
| `corepack pnpm release:local:full` | Load the built `atlas-full` into wrangler's local R2 |
| `corepack pnpm forge:sample` | Build the Forge's tables and the atlas release from the committed 200-protein sample, offline, into `build/tables/sample/` and `build/release/atlas-sample/` |
| `corepack pnpm forge:full` | The same for every reviewed human protein, into `build/tables/full/` and `build/release/atlas-full/`; downloads about 250 MB once |
| `corepack pnpm deploy:dry-run` | Package the staging and production Workers without uploading anything |
| `corepack pnpm lint` | Biome lint |
| `corepack pnpm format` | Biome format, writing changes |
| `corepack pnpm typecheck` | TypeScript in every package |
| `corepack pnpm test` | Vitest in every package |
| `corepack pnpm build` | Build every package and the app |
| `corepack pnpm budget` | Print every chunk's size; fail if first-load JavaScript is over 150 KB gzip |
| `corepack pnpm check` | All of the above but `dev`, with format in verify mode |
| `corepack pnpm check:py` | ruff, mypy, pytest, the licence ledger, the sample snapshots against the lock, the data dictionary, and the sample build, in `forge/` |
| `corepack pnpm check:e2e` | Build `atlas-sample` and the app, load local R2, then run the Playwright tests |
| `corepack pnpm e2e:full` | After `forge:full`: load `atlas-full`, build the app reading it, and run the browser tests in `apps/web/e2e-full/` (not part of `check:all` or CI) |
| `corepack pnpm check:all` | `check`, `check:py` and `check:e2e` |

## Repository map

| Path | What |
|---|---|
| `apps/web/` | The app (React, Vite, TanStack Router, Tailwind) and its Worker (`worker/`: the Hono API and the `/release/` route over R2), deployed as one Worker with static assets; environments in `wrangler.jsonc`; Playwright tests in `e2e/` (on `atlas-sample`) and `e2e-full/` (on `atlas-full`, local only) |
| `apps/web/scripts/` | The bundle budget, the GPU measurement, the search timing, the release upload command (`release-upload/`) and the post-deploy check (`deploy-check/`) |
| `packages/protocol/` | `@genomecanvas/protocol`: typed entity identifiers, the command vocabulary (`focus`, its validation and pure reducer; decision record 13), the naming rule for release files, and test vectors shared with Python (`vectors/`) |
| `packages/query/` | `@genomecanvas/query`: reads an atlas release in two stages (map, then names), checks lengths, hashes and every file against the others, decodes the points format, and finds proteins by name |
| `packages/engine/` | `@genomecanvas/engine`: the atlas renderer on three.js and WebGL 2, drawing only proteins with a position; camera moves and group-label placement; no React |
| `packages/ui/` | `@genomecanvas/ui`: design tokens as CSS variables, wired into Tailwind, and the computed colour-vision check of the class palette |
| `forge/` | The Python data pipeline, the Forge: the licence ledger (`sources.yaml`), pinned downloads (`downloads.lock.json`), the stage runner (`src/forge/pipeline/`), UniProt (`src/forge/uniprot/`), identity (`src/forge/identity/`), the similarity map and atlas release (`src/forge/atlas/`), and the commands that compute pinned derived artifacts (`src/forge/derive.py`) |
| `forge/derived/` | Pinned derived artifacts (decision record 12): the projection behind the compact vectors and the similarity map, full and sample, recorded with their provenance in `forge/derived.lock.json` |
| `forge/snapshots/` | The 200-protein sample the `sample` profile builds from, with UniProt's and HGNC's attribution |
| `infra/` | OpenTofu: the release buckets (`cloudflare/`) and optional repository settings (`github/`) |
| `tools/lighthouse/` | Lighthouse, three runs against the built site; its own lockfile, run in CI |
| `.github/workflows/` | CI, CodeQL, deploy on push, and a preview per pull request |
| `docs/formats/` | Binary and file formats: points (version 1; version 0 retired), compact vectors, and the atlas release |
| `docs/data/` | The data dictionary, generated from the Forge's table declarations, and `reading-the-map.md`, for visitors |
| `docs/runbooks/` | Steps only the owner can take, starting with `first-deploy.md` |
| `docs/adr/` | Architecture decision records |
| `docs/licensing.md` | How code and data are licensed |
| `docs/build/` | Build status, work orders and reports |
| `Documents/` | The 2.0 plan and the version 1 specification |
| `reports/`, `research_notes/` | The research behind the plan |

`packages/agent`, `python/` and `evals/` arrive in later steps.

## Read more

- The plan: [`Documents/genomecanvas-2.0-plan.md`](Documents/genomecanvas-2.0-plan.md)
- Decisions: [`docs/adr/`](docs/adr/README.md)
- Where the project stands and what comes next: [`PROJECT.md`](PROJECT.md); how each step was verified: [`docs/build/STATUS.md`](docs/build/STATUS.md)
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Licensing](docs/licensing.md)

## Licence

Code is licensed under [Apache-2.0](LICENSE). The dataset's licence is described
in [`docs/licensing.md`](docs/licensing.md).
