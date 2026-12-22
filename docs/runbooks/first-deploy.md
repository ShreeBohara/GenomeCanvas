# Publishing the sample for the first time

For the owner. It takes about 30 minutes and needs no earlier experience with
Cloudflare. At the end, the 200-protein sample of the atlas is online at a free
`workers.dev` address.

**Nothing publishes by itself.** Creating the account, the buckets and the
secrets changes nothing that anyone can see. A site appears only when you start
the Deploy workflow and then approve it, and each start publishes one commit
once ([ADR 19](../adr/0019-publishing-by-hand.md)). No build session runs any
step on this page.

Two places to fill in as you go:

- `<subdomain>`: your `workers.dev` subdomain, from step 1.
- `<run>`: the number of the run you start in step 6.

## Before you start

You need the repository on your computer, Node 20.19 or newer with corepack,
and the [GitHub CLI](https://cli.github.com). In a terminal, at the top folder
of the repository, run every command on this page.

```bash
corepack pnpm install --frozen-lockfile
```

You should see it finish with a line starting `Done in`.

```bash
gh auth status
```

You should see `Logged in to github.com account` with your name. The token
scopes must include `repo` and `workflow`. If not, run `gh auth login`.

## 1. Cloudflare account and subdomain (5 minutes)

1. Sign up at <https://dash.cloudflare.com/sign-up> and open the link Cloudflare
   emails you. The free plan is enough (see [What it costs](#what-it-costs)).
   You should see the dashboard's home page.
2. In the dashboard, open **Workers & Pages**. Next to **Your subdomain** is a
   name ending in `.workers.dev`. Keep it, or press **Change** and choose
   another. The part before `.workers.dev` is your `<subdomain>`.

The site's address will be
`https://genomecanvas-staging.<subdomain>.workers.dev`.

## 2. R2 and the two buckets (5 minutes)

R2 is Cloudflare's file storage. The data the app reads lives there.

1. In the dashboard, open **Storage & databases**, then **R2**, then
   **Overview**, and complete the checkout that adds R2 to your account. It may
   ask for a payment method. Use inside the free allowance is not charged. You
   should end on the R2 overview, with a button to create a bucket.
2. Sign wrangler, Cloudflare's command-line tool, in to your account:

   ```bash
   corepack pnpm --filter @genomecanvas/web exec wrangler login
   ```

   A browser window opens. Press **Allow**. The terminal should print
   `Successfully logged in.`

3. Make the two buckets, one command at a time:

   ```bash
   corepack pnpm --filter @genomecanvas/web exec wrangler r2 bucket create genomecanvas-releases-staging --update-config=false
   ```

   ```bash
   corepack pnpm --filter @genomecanvas/web exec wrangler r2 bucket create genomecanvas-releases-production --update-config=false
   ```

   Each should print `Created bucket` with the bucket's name.
   `--update-config=false` stops wrangler offering to edit
   `apps/web/wrangler.jsonc`, which already names both buckets.

4. Note your **account ID**, 32 letters and digits:

   ```bash
   corepack pnpm --filter @genomecanvas/web exec wrangler whoami
   ```

   It is in the table, under `Account ID`. It is not a password, but keep it out
   of the repository.

5. Sign wrangler out again, so that no key to your account stays on disk:

   ```bash
   corepack pnpm --filter @genomecanvas/web exec wrangler logout
   ```

The same two buckets are described as code in `infra/cloudflare/`. You do not
need it; [`infra/README.md`](../../infra/README.md) says how to adopt it later.

## 3. A token for GitHub (3 minutes)

The token lets the Deploy workflow upload the data and publish the app, and
nothing else.

1. In the dashboard, open your profile icon, **Settings**, then **API tokens**,
   and press **Create token**.
2. Name it `genomecanvas-github-staging`, start from scratch, and add an
   **account** policy with exactly these two permissions, for your account only:
   - **Workers Scripts: Edit**
   - **Workers R2 Storage: Edit**
3. Set the expiry to **1 year**, continue to the summary and create it.

You should see the token once. Leave the page open until step 5 is done. Do not
paste it into a file or a chat. Do not use the "Edit Cloudflare Workers"
template, which allows far more than this project needs.

## 4. The place that guards the secrets (5 minutes)

A GitHub *environment* holds secrets and hands them to a run only after you
approve it. Make it **before** storing anything in it.

In the repository on github.com: **Settings**, **Environments**,
**New environment**. Name it `staging` and press **Configure environment**.
Then:

1. Tick **Required reviewers**, add yourself, and leave **Prevent self-review**
   unticked (otherwise nobody could approve your own run).
2. Untick **Allow administrators to bypass configured protection rules**.
3. Press **Save protection rules**.
4. Under **Deployment branches and tags**, choose **Selected branches and
   tags**, press **Add deployment branch or tag rule**, keep the type
   **Branch**, enter `v2` and press **Add rule**.

Check it:

```bash
gh api 'repos/{owner}/{repo}/environments/staging' --jq '[.protection_rules[].type, .can_admins_bypass]'
```

```bash
gh api 'repos/{owner}/{repo}/environments/staging/deployment-branch-policies' --jq '[.branch_policies[].name]'
```

The first list should hold `required_reviewers`, `branch_policy` and `false`
(administrators cannot skip the approval). The second should be `["v2"]`. Type `{owner}` and `{repo}` as they
are: `gh` fills them in.

## 5. Store the two secrets (2 minutes)

Each command asks you to paste the value and does not show it.

```bash
gh secret set CLOUDFLARE_API_TOKEN --env staging
```

```bash
gh secret set CLOUDFLARE_ACCOUNT_ID --env staging
```

Check where they are:

```bash
gh secret list --env staging
```

```bash
gh secret list
```

The first should list both names. The second should list neither: a secret
stored for the whole repository can be read without your approval. If one is
there, remove it with `gh secret delete <name>`.

Nothing has been published. You can close the token page.

## 6. Publish the approved commit (5 minutes)

You approved one publication: the sample at commit
`94ddd341aa7592e3a9ac4fb84b1a1ea92713f37e`. It is from 3 December, before the
3D structures, the function text on protein pages and the shapes on the map. To
publish something newer instead, read [Publishing a later
commit](#publishing-a-later-commit) first. Start it:

```bash
gh workflow run 430769527 --ref v2 -f commit=94ddd341aa7592e3a9ac4fb84b1a1ea92713f37e -f environment=staging
```

`430769527` is the Deploy workflow's number. Until this work is on `main`,
GitHub cannot find the workflow by its file name, and shows no **Run workflow**
button for it.

You should see a line saying that a `workflow_dispatch` event was created. If
GitHub refuses the command instead, stop and tell the lead; nothing has
happened.

Find the run:

```bash
gh run list --workflow 430769527 --limit 1
```

The newest one is titled
`Publish the sample at 94ddd341… to staging`, with the commit in full. The long
number in the `ID` column is `<run>`. Open it:

```bash
gh run view <run> --web
```

The first job, **Check the request**, turns green and its log ends
`Publishing 94ddd341… to staging.` The second waits. Read the title once more,
press **Review deployments**, tick `staging` and press **Approve and deploy**.
This is the moment the secrets are used.

The job then builds the app, uploads the sample, deploys and checks the address.
It takes a few minutes and is stopped after 15. When both jobs are green, the
run's page shows the address.

| If it fails with | Do this |
|---|---|
| `lacks a Cloudflare secret` | Step 5: the secrets are not in the `staging` environment |
| `no workers.dev address` | Step 1: check your subdomain, then start the run again |
| An authentication error naming a permission | Add that one permission to the token, then **Re-run failed jobs** |
| `Nothing was published.` in the first job | The message says which part of the command to correct |

## 7. Check the result (3 minutes)

Run these with your subdomain.

```bash
curl -s https://genomecanvas-staging.<subdomain>.workers.dev/api/health
```

```bash
curl -sI https://genomecanvas-staging.<subdomain>.workers.dev/release/atlas-sample/manifest.json
```

```bash
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' -H 'Range: bytes=0-15' https://genomecanvas-staging.<subdomain>.workers.dev/release/atlas-sample/manifest.json
```

You should see, in turn: `{"status":"ok"}`; a `200` answer with
`cache-control: no-cache`; and `206 16`. A new address can take a minute or two
to answer.

Then open the address in a browser. You should see a map titled **Human
proteome**, the words "195 of the 200 reviewed human proteins are mapped" and a
notice that this is sample data. Type `BRCA1` in the search box and open it.

## Publishing a later commit

Choose a commit on `v2`. See what has changed since the approved one, and copy
the full 40 digits of the one you want:

```bash
git fetch origin
```

```bash
git log --format='%H %s' 94ddd34..origin/v2
```

Check that GitHub's tests passed on it:

```bash
gh run list --commit <commit> --workflow CI
```

Then start step 6 with that commit in place of the approved one. A new run asks
for your approval again. A later commit can upload more than the approved one:
on 21 December 2026 the sample was 148 KB at `94ddd34` and 12 MB on `v2`.

## Rolling back

Publish the earlier commit again, with the command in step 6. This puts back
both the app and the list of data files the app reads.

If only the Worker is at fault and you want it back in seconds, sign in (step
2), then list the versions. Each one's message is the commit it was built from.

```bash
corepack pnpm --filter @genomecanvas/web exec wrangler deployments list --name genomecanvas-staging
```

```bash
corepack pnpm --filter @genomecanvas/web exec wrangler rollback <version-id> --name genomecanvas-staging
```

This changes the Worker and its app files, not the data in the bucket.

## Stopping

**No more publications.** Nothing publishes unless you start and approve a run.
To remove the means as well, delete the secrets, then delete the token in the
Cloudflare dashboard.

```bash
gh secret delete CLOUDFLARE_API_TOKEN --env staging
```

```bash
gh secret delete CLOUDFLARE_ACCOUNT_ID --env staging
```

**Take the site offline.** Removing the secrets leaves what is published
running. In the dashboard, open **Workers & Pages**, the Worker
`genomecanvas-staging`, **Settings**, **Domains & Routes**, and disable both
**workers.dev** and **Version URLs**. Disabling only the first leaves every
version reachable at its own address. The next publication turns both on again.

To remove the Worker for good (this cannot be undone; the bucket and its files
stay):

```bash
corepack pnpm --filter @genomecanvas/web exec wrangler delete genomecanvas-staging
```

## Production, later

Production publishes commits on `main`, so it waits until you have merged `v2`.
Then repeat steps 3 to 7 with these differences:

- A second token, named `genomecanvas-github-production`, so that either can be
  withdrawn alone.
- A second environment, `production`, whose only branch rule is `main`.
- `--env production` on the secret commands.
- Start it from `main`:

  ```bash
  gh workflow run 430769527 --ref main -f commit=<commit on main> -f environment=production
  ```

## What it costs

Read from Cloudflare's pricing and limits pages on 2026-12-21.

| Service | Free allowance | Beyond it |
|---|---|---|
| Workers, free plan | 100,000 requests a day, 10 ms of processor time each | Requests fail with error 1027 until midnight UTC. Nothing is charged. The paid plan is $5 a month and includes 10 million requests a month |
| Static files (the app itself) | Free, with no limit | — |
| R2 storage | 10 GB-month | $0.0185 per GB-month for a subscription started from 1 January 2027; $0.015 until 15 March 2027 for one started before |
| R2 writes | 1 million a month | $4.50 per million |
| R2 reads | 10 million a month | $0.36 per million |
| Data sent out of R2 | Free | — |

What uses it, measured on a computer running the built app on 2026-12-21:

- The app's own files are free. A request for data (under `/release/`), for the
  API (`/api/`) or for a protein page (`/p/`) runs the Worker and counts.
- At the approved commit, a first visit to the map makes five such requests and
  a first visit to a protein page seven, so the free plan carries roughly 14,000
  to 20,000 first visits a day. Each request reads R2 once or twice. Browsers
  then keep the data files and only ask again for the list of them.
- The sample uploads 148 KB at the approved commit. Release files are never
  deleted, so each later publication adds what changed. Even the current
  12 MB sample could be replaced several hundred times inside the free 10 GB.

## Not covered here

- A domain of your own.
- The optional repository settings in `infra/github/` and private vulnerability
  reporting: see [`infra/README.md`](../../infra/README.md).
