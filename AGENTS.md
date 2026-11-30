# GenomeCanvas: how to work in this repository

For every agent and every person working here, whatever tool they use. `CLAUDE.md` only points at this file.

**Read [`PROJECT.md`](PROJECT.md) first.** It is the single source of truth: what the project is, where it stands, what comes next and what is open to change. This file holds the standing rules and the commands.

GenomeCanvas 2.0 is being rebuilt from scratch on branch `v2`. Version 1 is frozen at tag `v1.0.0` (branch `legacy`).

## Who does what

- **The owner** decides anything that costs money, creates an account, deploys, merges into `main`, or makes something public beyond branch `v2`.
- **The lead** is one agent session on the strongest model available. It thinks, decides, writes work orders, starts workers, checks their work itself, and keeps `PROJECT.md` and the ledger current. If you were started without a work order, you are the lead; `PROJECT.md` section 8 says how the work is run.
- **A worker** is a separate session on a model the lead chose for the task. It carries out exactly one work order from `docs/build/briefs/`, writes `docs/build/reports/<step>.md`, and replies with the same text. The report's first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`; its second says how many exit criteria passed. Where the plan and a work order disagree, the work order wins and the report says so.

## Hard rules

1. **Branch.** Work only on `v2`. Never check out, commit to, merge into, rebase or delete `main`, `legacy` or any tag. Never force anything. The owner has allowed pushing `v2`: push only `v2`, only to `origin`, and only commits that already pass `corepack pnpm check:all` locally. Never push tags or any other branch. Only the lead touches pull requests, and nothing is merged into `main` without the owner's word.
2. **No accounts, credentials, purchases or deployments.** If a step needs one, write the exact commands into a runbook under `docs/runbooks/` and report that item as blocked. Do the rest.
3. **No `sudo` and no global installs** (`npm i -g`, `brew`, `pipx`), and never pipe an installer from the internet into a shell. If a tool is missing, say so in the report.
4. **Do not delete or rewrite** `Documents/`, `reports/`, `research_notes/`, `RESUME_DOSSIER.md`, or another step's work order or report. Only the lead edits `PROJECT.md` and `docs/build/STATUS.md`.
5. **Stay inside the work order.** Ideas for anything else go in the report, not in the diff.
6. **Data honesty.** Never fabricate and never substitute silently. A missing value is recorded as missing, with the reason. Version 1 turned two failed downloads into invented structures through a bare `except`; do not repeat that.
7. **Measure, then claim.** A report states what was run and what it printed. "Should work" is not evidence. A test nobody has seen fail is not evidence either: where it is cheap, break the thing once and watch the test go red.
8. **Check versions against the registry before pinning.** Version numbers in the plan or a work order may be stale.
9. **No secrets in the repository,** including in tests, fixtures and examples.
10. **No absolute local paths, usernames or machine names in committed files.** Write `<repository>` or a relative path. Reports included.
11. **One writer per checkout.** Two sessions never change the same checkout at the same time. Work in parallel only in separate worktrees or clones, on files that do not overlap.

## Engineering conventions

- **TypeScript:** strict mode, no `any`, no non-null assertions without a comment saying why. Named exports. Small modules with one job.
- **Python:** type hints everywhere, checked. No bare `except`. Functions that touch the network or disk are separate from functions that compute.
- **Tests** sit beside the code they test. Unit tests never touch the network. Assert on something only the code under test could have produced.
- **Determinism.** Builds and data outputs are byte-identical for identical inputs: sorted keys, fixed seeds, no timestamps inside artifacts.
- **Dependencies.** Each new runtime dependency gets one line of justification in the commit message. Prefer the platform and the standard library.
- **Commits.** Small, one concern each, imperative subject under 72 characters, a body that says why. End each commit message with the attribution line your tool gives you, if it gives one.
- **Comments** explain why, never what.

## Product rules that reach into code

- Words on screen are about biology, never about the interface. No internal state and no raw enum values in anything a user reads.
- Every value shown to a user carries its kind: measured, curated, predicted or generated (plan section 4.10).
- Everything is reachable by keyboard, and motion is off when the system asks for reduced motion.
- The interface's actions go through the typed command vocabulary (plan section 4.5). Nothing mutates view state behind it.
- Every number on screen is read from the release, never typed into the app, and a test must be able to tell the difference.
- The interface is the owner's priority; `PROJECT.md` section 6 sets the bar. A change to `apps/` or `packages/` is not done until someone has looked at it at phone and desktop sizes, in both themes.

## Commands

Run from the repository root. pnpm only through corepack; never `corepack enable`. Set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` in non-interactive shells.

- Install: `corepack pnpm install --frozen-lockfile`, and `uv sync --frozen` inside `forge/`. Chromium for the end-to-end tests, once: `corepack pnpm e2e:install`.
- Run it: `corepack pnpm dev` builds `atlas-sample` (200 real proteins, offline), loads it into wrangler's local R2, and serves the app and its Worker on port 5173. `corepack pnpm dev:full` does the same with `atlas-full`, the whole proteome. The app reads the release only through the Worker's `/release/` route, from `/release/atlas-sample/` unless `VITE_RELEASE_BASE_URL` says otherwise.
- Everything, both languages and the browser tests: `corepack pnpm check:all`.
- TypeScript: `corepack pnpm check` runs `lint`, `format:check`, `typecheck`, `test`, `build` and `budget`, each also a script of its own. `corepack pnpm format` rewrites files.
- Python: `corepack pnpm check:py` runs ruff (lint and format check), mypy, pytest and the ledger check in `forge/`. Single tools: `uv run ruff check .`, `uv run mypy`, `uv run pytest` inside `forge/`.
- The app's release: `corepack pnpm forge:sample` builds `atlas-sample` into `build/release/atlas-sample/` (ignored by git); `corepack pnpm release:local` loads it into wrangler's local R2 (`apps/web/.wrangler/state`) as release `atlas-sample`. `corepack pnpm release:local:full` loads a built `atlas-full`. The app reads `release/1` only; `release/0` and `forge.skeleton` are gone.
- Upload a release: `corepack pnpm --filter @genomecanvas/web run release:upload <folder> --release <name> (--local | --env staging|production)` prints the plan and changes nothing; `--apply` uploads, and with `--env` needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Sessions never run it with `--env` and `--apply`.
- Deploys: `corepack pnpm deploy:dry-run` packages staging and production without credentials. The environment is chosen at build time with `CLOUDFLARE_ENV`, not with `wrangler --env`. Real deploys happen only in `.github/workflows/deploy.yml`, once the owner has stored the secrets (`docs/runbooks/first-deploy.md`).
- OpenTofu: `infra/tofu.sh` runs it from the pinned container image (Docker, only for this): `infra/tofu.sh fmt -check -recursive`, `infra/tofu.sh -chdir=cloudflare init -backend=false -lockfile=readonly`, `infra/tofu.sh -chdir=cloudflare validate`. Never `plan` or `apply` against a real account.
- Lighthouse: with `vite preview` serving on port 4173, `node run.mjs` inside `tools/lighthouse/` (its own lockfile: `corepack pnpm --dir tools/lighthouse install --frozen-lockfile --ignore-workspace`).
- End to end: `corepack pnpm check:e2e` builds `atlas-sample` and the app, loads local R2, then runs Playwright against `vite preview`. `corepack pnpm e2e` alone reuses an existing build and local R2 (Playwright imports the packages' `dist`, so run `build` first after changing them). On the whole proteome, after `forge:full`: `corepack pnpm e2e:full` (tests in `apps/web/e2e-full/`; never part of `check:all` or CI; it leaves `dist` built for `atlas-full`, so `check:e2e` rebuilds).
- Frame time on the real GPU: with `dev:full` running, `node scripts/measure.mjs [repeat] [frames]` inside `apps/web/` (repeat 0, the default, draws the release as it is). Search timing on the full data: `corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source scripts/measure-search.ts`. The palette's closest pairs under simulated colour-vision deficiency: `corepack pnpm --filter @genomecanvas/web exec tsx ../../packages/ui/scripts/palette-report.ts`.
- Licence ledger: `uv run python -m forge.ledger check` inside `forge/` (add `--today YYYY-MM-DD` to check against another date).
- The Forge, inside `forge/`: `uv run python -m forge build --profile sample --out ../build/tables/sample --atlas-out ../build/release/atlas-sample` builds the tables and the atlas release from the committed snapshots and pinned derived artifacts and never opens a connection; `--profile full --out ../build/tables/full --atlas-out ../build/release/atlas-full` builds every reviewed human protein, downloading what `downloads.lock.json` names once into `build/forge-cache/downloads/` (root scripts `forge:sample`, `forge:full`). `python -m forge lock verify` checks the snapshots against the lock; `python -m forge lock refresh uniprot|hgnc` pins newer upstream files (network; never part of a build); `python -m forge sample select --release <full release>` and `python -m forge sample cut` regenerate the sample, including the sample variants of the derived artifacts; `python -m forge dictionary` rewrites `docs/data/dictionary.md` (`--check` fails if stale). The full build runs on GitHub when a push to `v2` changes either lock or its workflow, and by hand with `gh workflow run 430851253 --ref v2` (by id: GitHub finds a workflow by file name only once it is on `main`).
- Pinned derived artifacts (decision record 12), inside `forge/`, needing the optional group (`uv sync --group analysis`) and a full table release: `uv run --group analysis python -m forge derive projection --tables ../build/tables/full` and `... derive map --tables ../build/tables/full` recompute and re-pin `forge/derived/` and `forge/derived.lock.json`; then `python -m forge sample cut`. Never part of a build or CI.
- Workflows: `actionlint` validates `.github/workflows/`.
