STATUS: PARTIAL
Exit criteria: 9 of 10 passed
Commits: `2be6ccc..23f3618` (16, the first report `20fc0ef` among them) on `claude/publish-by-hand-45d362`, from `ebc1394`, then this report's commit. Nothing is pushed, no pull request was opened or edited, and nothing was started on GitHub.

Adding the two secrets now publishes nothing. A publication is one start of the Deploy workflow that names a commit and an environment, followed by the owner's approval. The setup guide and the README are rewritten.

**One criterion is not met:** the browser tests never passed in a single run here, at a load of 50 to 300 on 11 cores. All 157 passed at least once, 14 of them only with longer waits. The lead should run `check:all` on a quiet machine.

Before the owner follows the guide, two things need a decision or an action: **the approved commit `94ddd34` has no 3D structures, no function text and no shapes on the map** (criterion 5), and the workflow has to be on `origin/v2` before it can be started.

## Exit criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | `check:all` exits 0 | **Not passed** | `check` and `check:py` exit 0. `check:e2e` exits 1: browser tests time out on this loaded Mac. Below |
| 2 | `actionlint`; every workflow | Pass | `actionlint` prints nothing, exit 0. Table below |
| 3 | The test fails for each forbidden change | Pass | Table below; restored, exit 0 |
| 4 | Each refusal, with its message | Pass | Table below; each exits 1 |
| 5 | The approved commit builds to the staging dry run; what it shows | Pass | Below, with a picture |
| 6 | Every command and click in the guide | Pass | Table below |
| 7 | README at two widths; links; numbers | Pass | Below |
| 8 | The two texts | Pass | Below |
| 9 | Comment stripping, before and after | Pass | 107,988 ms to 1.2 ms on 240,002 bytes |
| 10 | Clean tree, small commits, nothing pushed or started | Pass | Below |

### 1. The checks

On `0b139a8`, with `GC_DEV_PORT=5185 GC_PREVIEW_PORT=4185 COREPACK_ENABLE_DOWNLOAD_PROMPT=0`. The commits after it change only Markdown and pictures. Load is the one-minute average on 11 cores; other projects kept it high all afternoon.

| Run | Load, start and end | Result |
|---|---|---|
| `corepack pnpm check` | 71, 126 | exit 1: two tests in `packages/engine/src/point-index.test.ts` passed their 5 s limit. The file alone: `12 passed` |
| `corepack pnpm check`, again | 55, 57 | exit 0: `First-load JavaScript: 119.3 KB gzip, within the 150.0 KB budget.` |
| `corepack pnpm check:py` | 126, 299 | exit 0: `272 passed`, `checks: 61 passed, 0 failed` |
| `corepack pnpm check:e2e` | 299, 53 | exit 1: `123 passed`, `34 failed` |
| `corepack pnpm check:e2e`, again | 57, 126 | exit 1: `127 passed`, `30 failed` |
| `atlas`, `map-engine` and `map-shapes` specs alone | 90, 110 | `19 passed`, `21 failed` |
| Those 21, with longer waits | 107, 108 | `21 passed (7.1m)` |

For the last run a temporary, untracked settings file raised the test limit to 300 s and each wait to 90 s. It is deleted; no limit in the repository changed.

Why this looks like load and not a fault:

- Every one of the 157 tests passed at least once: 143 under the repository's settings, 14 only with longer waits, none never.
- The failures are waits for the map to draw in software, which wants the most CPU.
- CI passed on `87b8d5a`, the head of `origin/v2`. From there to this branch, `apps/web/src`, `apps/web/e2e`, `packages` and `forge` differ only in `token-sheet.ts` and its test, which only unit tests use.

It is still not the criterion: `check:all` has not exited 0.

### 2. Workflows

`actionlint` prints nothing and exits 0.

| Workflow | How it can start | Sees a Cloudflare secret |
|---|---|---|
| `ci.yml` | push to `v2` or `main`; pull request | No |
| `codeql.yml` | push to `v2` or `main`; pull request; weekly schedule | No |
| `deploy.yml` | by hand only (`workflow_dispatch`) | Yes, from a GitHub environment |
| `forge-full.yml` | by hand; push to `v2` that touches its paths | No |

`preview.yml` is removed.

### 3. The test seen to fail

`cd apps/web && corepack pnpm exec vitest run scripts/publishing/rules.test.ts -t "this repository"`

| Change | Result | Message |
|---|---|---|
| `push` back in `deploy.yml` | 2 failed, exit 1 | `deploy.yml: can see a Cloudflare secret, so it may only start by hand, but also starts on push` |
| `pull_request` in the workflow that sees the secrets | exit 1 | `… but also starts on pull_request` |
| `schedule` | exit 1 | `… but also starts on schedule` |
| `workflow_run` | exit 1 | `… but also starts on workflow_run` |
| A required check renamed to `Lighthouse (two runs)` | 1 failed, exit 1 | `infra/github requires "Lighthouse (two runs)", which is not the name of a CI job` |
| All restored | `3 passed \| 26 skipped`, exit 0 | |

The test found a real fault on its first run: the stale Python job name in `infra/github/variables.tf`.

### 4. The refusals

`sh .github/scripts/check-publish-request.sh` in a fresh clone holding `origin/v2` and `origin/main`, with the environment variables the workflow sets. Each refusal exits 1 and prints one line, `::error::Nothing was published. ` followed by:

| Asked for | Message |
|---|---|
| No commit | `No commit was named. Give all 40 digits of the commit to publish.` |
| `94ddd34` | `"94ddd34" has 7 digits: give all 40 of the commit.` |
| `v2` | `"v2" is not a commit: give all 40 hexadecimal digits, not a branch, a tag or a short form.` |
| A commit not on `v2`, to staging | `Commit 0e825cae… is not on v2, and staging publishes only commits on v2.` |
| A `v2` commit, to production | `Commit 94ddd341… is not on main, and production publishes only commits on main.` |
| Version 1's commit on `main` | `Commit 33b521ee… holds no version 2 app (apps/web/wrangler.jsonc is missing).` |
| Environment `preview` | `The environment must be staging or production, not "preview".` |
| A commit holding shell characters | `"??touch?pwned????id????rm?-rf?x" is not a commit: …` No file was made |
| An environment holding shell characters | `The environment must be staging or production, not "staging??touch?pwned".` |
| Production started from `v2` | `A production run is started from main (--ref main), not from "refs/heads/v2".` |

The approved commit to staging is accepted: `Publishing 94ddd341aa7592e3a9ac4fb84b1a1ea92713f37e to staging.`, exit 0. The same cases are tests in `apps/web/scripts/publishing/request.test.ts`.

### 5. The approved commit

In a scratch clone at `94ddd34`, the workflow's build steps ran in order and every one exited 0: `pnpm install --frozen-lockfile`, `uv sync --frozen`, `pnpm run forge:sample`, `CLOUDFLARE_ENV=staging pnpm run build`, the upload plan, `wrangler deploy --dry-run`.

```
Release "atlas-sample" to bucket genomecanvas-releases-staging (the staging account): 7 objects
Read 11 files from the assets directory
Total Upload: 97.15 KiB / gzip: 26.80 KiB
env.RELEASES (genomecanvas-releases-staging)      R2 Bucket
--dry-run: exiting now.
```

Served locally, it passes `deploy:check`, and the guide's three `curl` commands answer `{"status":"ok"}`, `200` with `cache-control: no-cache`, and `206 16`.

![The approved commit beside v2 on 21 December: the map, and the BRCA1 page](../visuals/publish-by-hand/approved-and-today.jpg)

How it differs from `v2` today (112 commits later):

- **No predicted structure** on protein pages, and no shapes on the map.
- **No function text**, location, disease, keywords or sequence features.
- The older interface: other typefaces and colours, no theme button, no search box on a protein page on a wide screen.
- The sample uploads 148 KB; today's uploads 12 MB.

The lead may want to ask the owner to approve a newer commit. The guide publishes `94ddd34` as approved and says what it lacks.

### 6. The guide's commands and clicks

"Help" means `--help` of the installed version (wrangler 4.86.0, `gh` 2.88.1). Nothing was signed in to, and no `gh` command here changed anything.

| Step | Command or click | How it was checked |
|---|---|---|
| Before | `corepack pnpm install --frozen-lockfile` | Run: `Done in 50.8s` |
| Before | `gh auth status` | Run: scopes include `repo` and `workflow` |
| 1 | Sign up | Not checked: needs an account. The address answers a script with 403 |
| 1 | Workers & Pages, **Your subdomain**, **Change** | Cloudflare's current documentation |
| 2 | R2 checkout | Cloudflare's current documentation. Whether it asks for a card was not checked |
| 2 | `wrangler login`, `logout` | Help and the messages in wrangler's source |
| 2 | `wrangler r2 bucket create … --update-config=false` | Help; wrangler's source shows the flag skips the question; message from source. Not run |
| 2 | `wrangler whoami` | Help and source (`Account ID` column). Not run |
| 3 | API token clicks and the two permissions | Cloudflare's token and permission pages (modified 18 December). Not clicked |
| 4 | Environment clicks | GitHub's current documentation: available to public repositories on a free plan. Not clicked |
| 4 | Two `gh api …/environments/staging…` commands | Endpoint run today: 404, as there is no environment. The `--jq` filters run on the documented response shape |
| 5 | `gh secret set … --env staging`, `gh secret list` | Help; `gh secret list` run: empty. Not set |
| 6 | `gh workflow run 430769527 --ref v2 -f …` | Help; the id read from GitHub. **Not run.** A dispatch from `v2` by id has worked for the full build, not yet for this workflow |
| 6 | `gh run list --workflow 430769527` | Run |
| 6 | `gh run view <run> --web` | Help |
| 6 | **Review deployments**, **Approve and deploy** | GitHub's documentation. Not clicked |
| 7 | Three `curl` commands | Run against the approved commit served locally |
| 7 | What the browser shows | Seen locally (the picture above) |
| Later | `git fetch`, `git log`, `gh run list --commit … --workflow CI` | Run |
| Roll back | `wrangler deployments list`, `rollback` | Help. Not run |
| Stop | `gh secret delete … --env`, `wrangler delete` | Help. Not run |
| Stop | Disabling workers.dev and Version URLs | Cloudflare's current documentation. Not clicked |
| Production | `--ref main -f environment=production` | The refusals in criterion 4. Cannot run before the merge |

`infra/README.md`: `infra/tofu.sh -chdir=cloudflare init -backend=false -lockfile=readonly` and `validate` run and succeed on this Mac. `console` shows that standard input now reaches the container (`"ANSWER READ"`; without `--interactive` it prints nothing). `plan`, `apply` and `import` were not run.

### 7. The README

Rendered by GitHub's own Markdown endpoint (`gh api markdown`), in page styles made to resemble GitHub's, and photographed at 1280 and 375 px: [desktop](../visuals/publish-by-hand/readme-desktop.jpg), [phone](../visuals/publish-by-hand/readme-phone.jpg). The picture in it, [`docs/images/map.png`](../../images/map.png), is the whole map, taken today.

A script over the ten changed documents and this report resolves every relative link and heading anchor, and fetches every outside address:

```
74 links in 11 documents
  403    https://dash.cloudflare.com/sign-up
  200    (the other seven outside addresses)
broken relative links: none
```

The 403 is Cloudflare turning away a script. `http://localhost:5173` is the one local address, and the README says it opens only on the computer running the app.

Sources of its numbers:

| Number | Source |
|---|---|
| 20,429 reviewed; 20,324 on the map; 105 not | `row_count` and `placed_count` in the full release's `manifest.json` |
| 17,361 with a function sentence; 3,068 without | Counted in the full build's `comments` table: 17,361 distinct accessions of type function, of 20,429 |
| 214 in pieces; 46 without a model | `structures.protein_counts` in the full manifest |
| 42 older sequences | `docs/build/reports/structure-release.md` |
| 200-protein sample | `row_count` of the sample manifest |
| 5.43 GB, 5.18 GB | Sizes in `forge/downloads.lock.json`: 5,427,302,929 bytes, of which the archive is 5,177,506,304 |
| About 900 MB | `du -sh`: `node_modules` 577 MB, `forge/.venv` 306 MB |
| About 8 GB | `du -sh` after a full build: downloads 5.1 GB, stages 1.3 GB, tables 90 MB, release 264 MB |
| Node 20.19; uv 0.11.29 | `engines` in `package.json`; CI's pinned uv |
| Source editions and licences | `forge/sources.yaml` |

"HER2 does not find ERBB2" is from the review of 21 December in `docs/build/STATUS.md` and was seen again in the full edition today: searching `HER2` answers "No protein matches", while `ERBB2` finds P04626.

### 9. Comment stripping

Input `/*` followed by `a/*` repeated, on this Mac while heavily loaded:

| Repetitions | Bytes | Before | After |
|---|---|---|---|
| 10,000 | 30,002 | 1,497 ms | 120 ms (first call, warming up) |
| 20,000 | 60,002 | 8,289 ms | 0.3 ms |
| 40,000 | 120,002 | 13,900 ms | 0.5 ms |
| 80,000 | 240,002 | 107,988 ms | 1.2 ms |

With the old pattern put back, the new tests fail (2 of 3; the hostile case after 27 s). One behaviour changes: a comment left open now runs to the end of the sheet, as in a browser, where before it stayed.

### 8. The two texts, not applied

**Description for draft pull request 5.** Drop the sentences about search and map names if `names-search-updates` has fixed them.

```markdown
This is the working branch for version 2 of GenomeCanvas, a rebuild from scratch. It is a draft and is **not ready to merge**.

## What it is

A free, open atlas of all 20,429 reviewed human proteins: a static app, one Cloudflare Worker that serves it and its data files, and a Python pipeline that builds those files. Version 1 is preserved at tag `v1.0.0` and on branch `legacy`.

## What works on this branch

- A map of the 20,324 proteins that have a UniProt embedding, with predicted backbones when zoomed in.
- Search by gene, name or accession, and a page for each protein: its AlphaFold model, what UniProt says it does with the evidence, and its sequence features.
- One two-step walkthrough, from p53 to titin, that can be read offline.
- Releases built from UniProt, HGNC and AlphaFold DB, versioned and checksummed.

## Not yet

Nothing is hosted. Search misses many everyday names (HER2 does not find ERBB2). Some names on the map sit over proteins of other groups. There is one walkthrough, no interaction or pathway data and no dataset download.

## Publishing

Nothing publishes on a push. The owner starts the Deploy workflow by hand, naming a commit and an environment, and approves it (`docs/adr/0019-publishing-by-hand.md`, `docs/runbooks/first-deploy.md`).

## Following the work

`PROJECT.md` says where it stands, `docs/build/STATUS.md` what has been verified, and `docs/build/` holds each step's work order and report.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```

**Repository description and topics,** for the owner to run. Until `v2` is merged it describes what `v2` holds, while `main` still shows version 1.

```bash
gh repo edit --description "A free, open atlas of all 20,429 reviewed human proteins: a map to explore, predicted structures, and what UniProt says each one does" --add-topic bioinformatics --add-topic proteins --add-topic proteomics --add-topic uniprot --add-topic alphafold --add-topic data-visualization --add-topic webgl --add-topic threejs --add-topic cloudflare-workers --add-topic typescript
```

### 10. Tree, commits and GitHub

```
$ git status --short          # after this report's commit
$ git ls-remote origin 'refs/heads/claude/publish-by-hand-45d362'
$ gh run list --workflow 430769527 --event workflow_dispatch
$
```

All three print nothing: the tree is clean, the branch is not on GitHub, and the Deploy workflow has never been started by hand. `git log --oneline ebc1394..HEAD` lists one concern per commit.

`origin/v2` is at `87b8d5a`, behind the commit this branch starts from, so the lead's push carries the work orders too.

## After the lead's check

Three corrections, in `aa82d74` and `23f3618`.

1. **A misplaced token now fails the tests.** The old test read only the steps' `env`. It now lists every place in `deploy.yml` that reads a secret, and expects exactly the token and account ID in the `env` of the three steps that talk to Cloudflare. `secretReferences` in `rules.ts` finds the places, with the same definition of a secret as the rule for all workflows.
2. **A refusal has to stop the run.** A new test expects no `if` on the deploy job and no `continue-on-error` on the request job or its check step. It also expects no `if` on the check step: a skipped check would let the deploy job start.
3. **The guide dates the approved commit 2 December.**

Each change to `deploy.yml` below was made alone, run with `vitest run scripts/publishing`, and undone.

| Change | Result | Failing test |
|---|---|---|
| Token in the deploy job's `env` | 1 failed of 41 | gives the token only to the steps that talk to Cloudflare |
| Token in the workflow's `env` | 1 failed | the same |
| Token in the request job's `env` | 2 failed | the same, and checks the request first |
| Token in another step's `env` | 1 failed | gives the token only to the steps… |
| Token in another step's `with` | 1 failed | the same |
| Token in another step's `run` | 2 failed | the same, and publishes nothing unless a person starts it |
| `if: always()` on the deploy job | 1 failed | lets a refusal stop the run |
| `continue-on-error` on the request job | 1 failed | the same |
| `continue-on-error` on the check step | 1 failed | the same |
| `if: false` on the check step | 1 failed | the same |

Restored: `41 passed`. Biome on `apps/web/scripts/publishing` and `tsc -p tsconfig.node.json --noEmit` exit 0. As asked, no `check`, build or browser test was run again.

Still not caught: one of the three steps could copy the token into `$GITHUB_ENV`, which would hand it to later steps without naming a secret anywhere new.

## What was built

- `.github/scripts/check-publish-request.sh` and a rewritten `deploy.yml`: `workflow_dispatch` only, inputs `commit` and `environment`, a first job with no secrets that checks them from the branch the run was started on, then a job in the named environment that does everything from that commit. The run's title says what and where.
- `apps/web/scripts/publishing/`: the rules and the refusals as tests, inside `check:all`.
- Decision record 19, an amendment to 9, the guide, the README and the small documents.
- `infra/tofu.sh` passes standard input to the container, so `apply` can be answered.
- A one-pass comment stripper in `token-sheet.ts`.

## Choices made

- **Secrets in GitHub environments, with a required reviewer and one allowed branch.** It holds for a public repository on a free plan. No repository-level copy. A separate token for production.
- **Previews removed, not started by hand.** The only pull request is `v2` itself; a preview is a second public address with its own copy of the data that nothing deletes, and one more workflow reading the token.
- **Staging is started from `v2` and production from `main`,** and the script enforces it. The environment's branch rule can only look at the branch a run starts on.
- **The check also refuses a commit without `apps/web/wrangler.jsonc`,** so version 1 cannot be published by mistake.
- **The guide makes the buckets with wrangler.** OpenTofu moved to `infra/README.md`, with `import` for buckets that already exist: one tool and one token fewer in the owner's half hour.
- **The test treats any environment, and any secret but GitHub's own token, as able to see a Cloudflare secret,** since it cannot know what an environment holds.
- **The README says that AI agents wrote version 2 under the owner's direction.** It is true and the research advises saying it, but it is a public statement about the owner: drop the sentence if unwanted.

## Versions pinned

`yaml` 2.9.1 (new development dependency of `apps/web`, the registry's latest on 21 December, ISC, no dependencies): the test has to read workflows as GitHub does, not by pattern.

## What the protection does not do

- The required approval stops a changed workflow. It does not stop someone holding the owner's own GitHub sign-in, which includes a session using `gh` on this Mac: it can start a run and approve it. Sessions are told never to.
- `v2` is pushed by agents, so staging's branch rule does not keep them out by itself. The approval does.
- Nothing tests the settings on github.com. The guide reads them back.

## Disk

The lead's note says to start no full build below 12 GB free. Free space was 8.5 GB when I read it, after the README's picture had been taken. No data was built or downloaded for this step: the picture used the full release copied from the main checkout. The three checks, which build only the sample, ran with about 9 GB free. My scratch clone at `94ddd34` is deleted.

## Blocked on the owner

- Everything in [`first-deploy.md`](../../runbooks/first-deploy.md): the account, the token, the environment, the secrets and the approval.
- Whether to publish `94ddd34` or approve a newer commit.
- Private vulnerability reporting is off, so `SECURITY.md`'s first route does not exist yet. The command is in `infra/README.md`.
- The repository description and topics.

## For the lead to verify

- `corepack pnpm check:all` on a quiet machine, or CI after the push.
- Before the owner starts anything: `v2` is pushed with these commits, and `gh workflow view 430769527 --ref v2 --yaml` shows the new workflow. That a start with inputs works from `v2` cannot be shown without starting one.
- After `names-search-updates` merges, two lines of the README's "What does not work yet" may have stopped being true.
- `PROJECT.md` still speaks of repository secrets and a staging run that skipped, and puts the download cache at 250 MB. It is yours to change.
- The pull request's text above, before applying it.

## What was learned

- **The missing secrets were the only guard.** A setup step that looked harmless would have published. Holding the secrets in an environment that waits for a person makes the guard something deliberate.
- **The approval was for much less than "the sample" suggests now.** The approved commit is from before most of what the atlas does. An approval by commit hash ages quickly; asking again with a picture beside it is cheap.
- **A first visit is two stages.** Counting requests after the page went quiet gave 2 on this loaded Mac; waiting for the names gave the real 5.
- **The browser tests have a load ceiling well below this Mac's bad days.** Waits of 5 s for a software-drawn map fail when several projects build at once. CI is the steadier judge.
- **A wrapper can be right and still unanswerable.** `tofu.sh` ran every non-interactive command, and could never have run `apply`.
- **The sample release grew eightyfold, from 148 KB to 12 MB,** when structures arrived, so old cost figures were wrong in kind, not only in date.

## Ideas outside this order

- Set `preview_urls` to false for staging: without previews nothing needs version addresses, and each is public.
- Describe the two environments and their rules in `infra/github`, so that the settings are code and can be compared.
- A separate, narrower token for uploading the data.
- A line in `AGENTS.md`: no session starts or approves the Deploy workflow.
