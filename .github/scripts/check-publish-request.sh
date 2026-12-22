#!/bin/sh
# Refuses a publication that is not fully named, before any job can read a
# secret. deploy.yml runs this from the branch the run was started from, before
# the chosen commit is checked out: the chosen commit cannot change these rules.
#
# Reads DEPLOY_ENVIRONMENT, DEPLOY_COMMIT and WORKFLOW_REF from the environment,
# never from arguments, in a clone that has every branch's history. Writes the
# checked commit and environment to GITHUB_OUTPUT.
set -eu

environment=${DEPLOY_ENVIRONMENT-}
commit=${DEPLOY_COMMIT-}
ref=${WORKFLOW_REF-}

# What was typed, made safe to print: anything that could end a line or start a
# workflow command becomes "?".
shown() {
  printf '%s' "$1" | LC_ALL=C tr -c 'A-Za-z0-9._/-' '?' | cut -c1-60
}

refuse() {
  printf '::error::Nothing was published. %s\n' "$1"
  exit 1
}

case $environment in
  staging) branch=v2 ;;
  production) branch=main ;;
  *) refuse "The environment must be staging or production, not \"$(shown "$environment")\"." ;;
esac

# Each environment's secrets are open to one branch only, so its run starts there.
if [ "$ref" != "refs/heads/$branch" ]; then
  refuse "A $environment run is started from $branch (--ref $branch), not from \"$(shown "$ref")\"."
fi

[ -n "$commit" ] || refuse "No commit was named. Give all 40 digits of the commit to publish."

case $commit in
  *[!0-9a-fA-F]*)
    refuse "\"$(shown "$commit")\" is not a commit: give all 40 hexadecimal digits, not a branch, a tag or a short form."
    ;;
esac
if [ ${#commit} -ne 40 ]; then
  refuse "\"$(shown "$commit")\" has ${#commit} digits: give all 40 of the commit."
fi
commit=$(printf '%s' "$commit" | LC_ALL=C tr 'A-F' 'a-f')

# `cat-file -t`, so that a tag's own identifier is not taken for the commit it names.
if [ "$(git cat-file -t "$commit" 2>/dev/null || true)" != commit ]; then
  refuse "There is no commit $commit in this repository."
fi
git rev-parse --verify --quiet "refs/remotes/origin/$branch" >/dev/null ||
  refuse "This clone has no $branch branch to check the commit against."
git merge-base --is-ancestor "$commit" "refs/remotes/origin/$branch" ||
  refuse "Commit $commit is not on $branch, and $environment publishes only commits on $branch."
# Version 1 is what main held before version 2 reached it, and it cannot be built here.
git cat-file -e "$commit:apps/web/wrangler.jsonc" 2>/dev/null ||
  refuse "Commit $commit holds no version 2 app (apps/web/wrangler.jsonc is missing)."

{
  echo "commit=$commit"
  echo "environment=$environment"
} >>"${GITHUB_OUTPUT:-/dev/stdout}"
echo "Publishing $commit to $environment."
