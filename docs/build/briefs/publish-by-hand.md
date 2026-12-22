# Work order: nothing is published unless the owner starts it, and a public page that tells the truth

**Round one, delivery, from 2026-12-21.** Nothing is deployed. The first deployment waits for two Cloudflare secrets that only the owner can add. A review of the whole project found that adding them would publish far more than the owner approved, that the setup guide would trip the person following it, and that the public page describes an earlier project. This step puts all three right, so that the owner can set up hosting in one sitting whenever they choose.

## Goal

The owner can add the two secrets and nothing happens. Publishing is one deliberate act by the owner that names a commit and an environment. The setup guide works the first time. Someone who opens the repository understands within a minute what GenomeCanvas is, what works today and what does not yet.

## What the review found, at `4b42616`

**Adding the secrets would publish on every push.** `deploy.yml` starts on each push to `v2` and `main`. `preview.yml` starts on each push to a pull request's branch, and draft pull request 5 is `v2` itself, so every push to `v2` would publish staging and a preview. All 46 runs of each have been skipped only because the secrets are missing. The owner approved one deployment, the 200-protein sample at commit `94ddd341aa7592e3a9ac4fb84b1a1ea92713f37e` (`PROJECT.md`, section 9). A start by hand from `v2` works before anything is merged: the full build has one successful `workflow_dispatch` run from `v2`, started by its id.

**The setup guide, `docs/runbooks/first-deploy.md`, has mistakes.**

- It deploys the tip of `v2` instead of the approved commit, and then every push.
- Step 4 offers `infra/tofu.sh` "in place of `tofu`" after `cd infra/cloudflare`. The wrapper takes paths relative to `infra/` and needs `-chdir=cloudflare`, and it gives the container no terminal, so `apply` cannot ask its question.
- `wrangler r2 bucket create` offers to add the bucket to `wrangler.jsonc`. The answer has to be no, because the file already names it.
- Step 7 starts the workflow by file name, which GitHub finds only once the file is on `main`. Deploy's id is 430769527.
- The production command cannot work before `v2` is merged, because `main` holds version 1.
- Its numbers are from November: the sample release is 11 MB on disk, not "under 8 KB", and the count of requests in a first visit needs measuring again.

**The public page describes an earlier project.** `README.md` is long, links to `localhost` as if anyone could open it, repeats the command table of `docs/commands.md`, and says the whole proteome downloads about 250 MB. The pinned downloads come to 5.43 GB, 5.18 GB of it the AlphaFold archive. Draft pull request 5 still says "No interface, no real data, nothing deployed". The repository has no description, topics or address.

**Small things beside them.** `infra/github/variables.tf` requires a CI job by a name it no longer has: "Python (ruff, mypy, pytest, licence ledger)" now ends in "licence ledger, sample build)", so applying that configuration would block every merge. `docs/licensing.md` says the owner will confirm the licences, which happened on 25 November, and its table of sources in use leaves out AlphaFold DB. `docs/adr/README.md` marks the licence decision as pending, and decision 4 (Mol*) as accepted although nothing in the app uses Mol*; decision 16 describes the viewer that was built. `SECURITY.md` invites reports about a model relay that does not exist. Code scanning has one open alert: the regular expression that strips comments in `packages/ui/src/token-sheet.ts`, line 30, can run slowly on hostile input.

## Read first

1. `AGENTS.md`: the hard rules, above all 1 (branch and pushes) and 2 (no accounts, credentials or deployments).
2. `PROJECT.md`, sections 1 to 4, 6 and 9.
3. `.github/workflows/`, `docs/runbooks/first-deploy.md`, `infra/README.md`, `infra/tofu.sh`, `apps/web/wrangler.jsonc`, and `deploy-check/` and `release-upload/` in `apps/web/scripts/`.
4. Decision records 1, 2, 5, 9 and 10, and the report `phase-1c`, which built the delivery.
5. For the README, `portfolio_signal_and_oss_launch.md` in `research_notes/GenomeCanvas 2 redesign research/`.

## Decisions already taken

- **One start by hand, one publication.** No push, pull request, schedule or other workflow publishes anything anywhere.
- **Whoever starts it names the commit in full, and the environment.** Staging takes a commit on `v2`, production a commit on `main`.
- **Only the sample is deployed for now.** Publishing the whole atlas is a later step of its own.
- **Cloudflare and GitHub Actions stay.** The owner does everything that needs an account; the guide says exactly what.
- **Decision record 19 is yours,** for publishing by hand. It amends decision 9.

## What is open, for you to decide with evidence

- **Where the secrets live.** A GitHub environment can hold them, let only one branch use them and wait for a named person's approval before a job sees them. That would keep the owner's word even if a later change to a workflow went wrong, which matters in a repository where agents push. Check the current GitHub documentation for what a public repository on a free plan gets. Prefer it if it holds up, and put the clicks in the guide.
- **Previews.** Start them by hand, or remove them until they are wanted. Say why.
- **The README's picture.** Use a current one of the real map. You can take it with `apps/web/scripts/capture-interface.mjs` and `corepack pnpm dev:full`.

## What to build

A. **Deploy by hand.** The commit and the environment are inputs. Before any job can read a secret, refuse a commit that is not 40 hexadecimal digits, a commit that is not on the environment's branch, and an environment that is not one of the two. Everything built, uploaded, deployed and checked comes from that commit. Inputs reach the shell only through environment variables. The run's title says what it publishes and where. Keep the check of the deployed address, and one deployment at a time for each environment.

B. **Previews** follow the same rule.

C. **A test that keeps it so,** inside `check:all`. It reads every workflow and fails when one that can see a Cloudflare secret can start in any way but by hand. It also fails when a check that `infra/github/` requires is not the name of a CI job. Put the refusals of A where a test can run them.

D. **The guide, put right.** It has to work the first time for someone who has never used Cloudflare, take about 30 minutes, and say at each step what they should see. It publishes the approved commit, and explains how to choose a later one, check the result, roll back and stop. Check every command as far as it goes without an account: its help text, a dry run, the current Cloudflare and GitHub documentation. Measure its numbers again.

E. **The README,** for a visitor with one minute: what GenomeCanvas is, one picture of it, what works today, what does not yet, how to run it and what that downloads, how it is built, where the data comes from, the licence. Commands stay in `docs/commands.md`. An address on `localhost` says that it opens only on a computer running the app. Nothing is hosted yet, and the page says so. It stays true until `v2` reaches `main`, and after.

F. **Two texts, in your report, not applied:** a new description for draft pull request 5, and a one-line description with topics for the repository, as the `gh repo edit` command the owner would run.

G. **The small things** listed above.

Never: start a workflow; deploy; sign in to anything; run `tofu plan` or `tofu apply`; set a secret; change a repository setting; edit a pull request.

## Constraints

- **Ports.** Set the `GC_DEV_PORT` and `GC_PREVIEW_PORT` your starting prompt gives you for every server and browser test.
- **Data.** `cp -cR <main checkout>/build ./build` gives you both built editions as an instant APFS clone. Never write into the main checkout or its `build/` folder.
- **This Mac is shared** with other projects' work. To save time, run `check` and `check:py` side by side, then `check:e2e`. Never run `check:py` and `check:e2e` at once in one checkout, because both rebuild the sample. The three parts passing on one commit count as `check:all`.
- **Two browser tests are sensitive to load.** `apps/web/e2e/commands.spec.ts`, lines 10 and 47, timed out on 21 December with a load of 74 to 93 on 11 cores, and passed with longer waits. If a browser test times out, note the load, run it again alone, and report both results. Do not raise a timeout in the repository to make it pass.

## Files

Yours: `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/licensing.md`, `docs/runbooks/first-deploy.md`, `docs/adr/README.md`, `docs/adr/0009-*.md` and `0019-*.md`, `infra/`, `.github/workflows/deploy.yml` and `preview.yml`, `ci.yml` only if your test needs it, `packages/ui/src/token-sheet.ts` and its test, the comments about deploys in `apps/web/wrangler.jsonc`, and in `docs/commands.md` the "Deploys" entry only.

The data step (`names-search-updates`) runs at the same time in its own worktree. Leave its files alone: `forge/`, `tools/check_*.py`, `packages/query/`, `apps/web/src/`, `docs/formats/`, `docs/data/` and `.github/workflows/forge-full.yml`.

## Not in scope

Deploying. The whole atlas on a public address. A domain. The interface. Anything on `main`, and any setting on GitHub or Cloudflare.

## Done when

Give the command and the last lines of its output for each.

1. With your ports set, `corepack pnpm check:all` exits 0.
2. `actionlint` passes. A table lists every workflow with how it can start and whether it can see a Cloudflare secret.
3. The test of C fails, and is restored, for each of these: `push` back in `deploy.yml`; `pull_request`, `schedule` and `workflow_run` in a workflow that sees the secrets; and a required check with a wrong name.
4. Each refusal of A, shown with its message: no commit, a short one, a branch name in its place, a commit that is not on the environment's branch, an unknown environment, and a value holding shell characters.
5. In a scratch clone at `94ddd34`, the workflow's own build steps run in order and end in the staging dry run. Show what a visitor would see at that commit, with a picture, and say in a few lines how it differs from `v2` today, so that the owner can decide whether to approve a newer one.
6. A table of every command and click in the guide: how you checked it, or why it could not be checked.
7. The README as GitHub renders it, seen at desktop and phone widths. Every link in the changed documents resolves. Every number has its source.
8. The two texts of F are in the report.
9. The comment stripping in `token-sheet.ts` on the hostile input the alert describes, `/*` followed by many repetitions of `a/*`: its time before and after.
10. The tree is clean, the commits are small, nothing is pushed, and nothing was started on GitHub.

## How to work

Decide and document; do not stop to ask. Where the facts disagree with this order, the facts win: say what you found. Commit on your own branch in your own worktree and do not push. The lead verifies your work, merges it into `v2`, pushes, and applies the pull request's text.

If the step runs long, cut the documents in G first, then the repository description in F, and report `STATUS: PARTIAL`. Do not cut A to D.

## Report

Write `docs/build/reports/publish-by-hand.md` in the format of the earlier reports, with a section on what was learned, commit it, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
