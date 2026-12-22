# 19. Publishing by hand, one commit at a time

Status: Accepted, 2026-12-21. Amends the delivery part of [decision 9](0009-opentofu-and-github-actions.md).

## Context

The deploy workflow started on every push to `v2` and `main`, and the preview
workflow on every pull request, one of which is `v2` itself. Nothing had ever
been published only because the two Cloudflare secrets did not exist: adding
them would have published the next push. The owner had approved one
publication, of the 200-protein sample at one commit.

## Decision

- **One start by hand is one publication.** The Deploy workflow has no trigger
  but `workflow_dispatch`. No push, pull request, schedule or other workflow
  publishes.
- **The start names a commit, in all 40 digits, and an environment.** Staging
  takes a commit on `v2` and is started from `v2`; production takes a commit on
  `main` and is started from `main`.
- **The request is checked first,** by `.github/scripts/check-publish-request.sh`
  taken from the branch the run was started on, in a job that has no secrets.
  Only then is the named commit checked out and built. A commit made before
  this rule can therefore be published under it.
- **The secrets live in a GitHub environment,** one per destination, which names
  the only branch that may use it and requires the owner's approval. None is
  stored for the whole repository.
- **No previews.** The preview workflow is removed. The one open pull request is
  `v2` itself, and a preview is a second public address, with its own copy of
  the data that nothing deletes, for a token one more workflow can read.
- **A test holds this.** `apps/web/scripts/publishing/` reads every workflow and
  fails when one that can see a secret other than GitHub's own token, or that
  uses an environment, may be started any other way.

## Alternatives rejected

- **Keep deploying on a push, behind a repository variable.** The switch is one
  setting, forgotten once on.
- **Start by hand, with secrets stored for the whole repository.** A workflow
  added or changed on any branch could read them, without asking anyone.
- **Publish by pushing a tag.** It is a push, and every session that can push
  `v2` can push a tag.
- **Keep previews, started by hand.** A second thing to guard for a review that
  `corepack pnpm dev` already gives.
- **Publish from the owner's computer.** It keeps a token on a laptop and leaves
  no record of what was published.

## Consequences

- Publishing takes a command and a click. `docs/runbooks/first-deploy.md` has
  both.
- The approval stops a changed workflow. It does not stop someone who holds the
  owner's own GitHub sign-in, including a session using the GitHub CLI on the
  owner's computer: that sign-in can start a run and approve it. Sessions are
  told never to.
- Sessions may push `v2`, so the branch rule on staging does not keep them out
  by itself. The required approval does.
- Until `main` holds the workflow, it is started by its number and has no button
  on github.com.
- GitHub creates an environment with no rules the first time a run names one
  that does not exist. It holds no secrets, so the run stops.
- Settings on github.com are not checked by any test. The guide shows how to
  read them back.
