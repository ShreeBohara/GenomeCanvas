// Runs .github/scripts/check-publish-request.sh, the refusals deploy.yml makes
// before any job can read a secret, against a repository built for the test.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("../../../../.github/scripts/check-publish-request.sh", import.meta.url),
);

let folder = "";
/** v1: only on main. onV2: on v2, with the app. offBranch: on neither. */
const commits = { v1: "", onV2: "", onMain: "", offBranch: "", tag: "" };

function git(...args: string[]): string {
  return execFileSync("git", args, {
    cwd: folder,
    encoding: "utf8",
    // Nothing from the machine's own git configuration.
    env: {
      PATH: process.env.PATH,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_SYSTEM: "/dev/null",
      GIT_AUTHOR_NAME: "test",
      GIT_AUTHOR_EMAIL: "test@example.test",
      GIT_COMMITTER_NAME: "test",
      GIT_COMMITTER_EMAIL: "test@example.test",
    },
  }).trim();
}

function commit(message: string): string {
  git("add", "-A");
  git("commit", "--allow-empty", "-m", message);
  return git("rev-parse", "HEAD");
}

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "genomecanvas-publish-"));
  git("init", "--quiet", "--initial-branch=main");
  commits.v1 = commit("version 1");
  git("update-ref", "refs/remotes/origin/main", commits.v1);

  git("checkout", "--quiet", "--orphan", "v2");
  mkdirSync(join(folder, "apps/web"), { recursive: true });
  writeFileSync(join(folder, "apps/web/wrangler.jsonc"), "{}\n");
  commits.onV2 = commit("version 2");
  git("update-ref", "refs/remotes/origin/v2", commits.onV2);
  git("tag", "-a", "release", "-m", "a tag with an identifier of its own");
  commits.tag = git("rev-parse", "release");

  git("checkout", "--quiet", "-b", "side");
  commits.offBranch = commit("never merged");

  // A commit of version 2 that only main has.
  git("checkout", "--quiet", "-b", "release-branch", commits.onV2);
  commits.onMain = commit("merged into main");
});

afterAll(() => {
  if (folder !== "") rmSync(folder, { recursive: true, force: true });
});

interface Request {
  readonly environment?: string;
  readonly commit?: string;
  readonly ref?: string;
}

function check(request: Request): { status: number | null; said: string; output: string } {
  const output = join(folder, "github-output");
  rmSync(output, { force: true });
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", GITHUB_OUTPUT: output };
  if (request.environment !== undefined) env.DEPLOY_ENVIRONMENT = request.environment;
  if (request.commit !== undefined) env.DEPLOY_COMMIT = request.commit;
  env.WORKFLOW_REF =
    request.ref ?? `refs/heads/${request.environment === "production" ? "main" : "v2"}`;
  const run = spawnSync("sh", [script], { cwd: folder, env, encoding: "utf8" });
  return {
    status: run.status,
    said: `${run.stdout}${run.stderr}`,
    output: existsSync(output) ? readFileSync(output, "utf8") : "",
  };
}

function refused(request: Request, message: RegExp): void {
  const result = check(request);
  expect(result.said).toMatch(message);
  expect(result.status).toBe(1);
  expect(result.output).toBe("");
}

describe("check-publish-request.sh", () => {
  it("accepts a commit on v2 for staging and hands it on in lower case", () => {
    const result = check({ environment: "staging", commit: commits.onV2.toUpperCase() });
    expect(result.status).toBe(0);
    expect(result.output).toBe(`commit=${commits.onV2}\nenvironment=staging\n`);
  });

  it("accepts a commit on main for production, once main holds version 2", () => {
    git("update-ref", "refs/remotes/origin/main", commits.onMain);
    const result = check({ environment: "production", commit: commits.onMain });
    git("update-ref", "refs/remotes/origin/main", commits.v1);
    expect(result.status).toBe(0);
    expect(result.output).toBe(`commit=${commits.onMain}\nenvironment=production\n`);
  });

  it("refuses no commit", () => {
    refused({ environment: "staging", commit: "" }, /No commit was named/);
    refused({ environment: "staging" }, /No commit was named/);
  });

  it("refuses a short commit", () => {
    refused({ environment: "staging", commit: commits.onV2.slice(0, 7) }, /has 7 digits/);
    refused({ environment: "staging", commit: `${commits.onV2}0` }, /has 41 digits/);
  });

  it("refuses a branch, a tag or an expression in place of a commit", () => {
    for (const named of ["v2", "release", "HEAD", "HEAD~1", `${commits.onV2}^`]) {
      refused({ environment: "staging", commit: named }, /is not a commit/);
    }
  });

  it("refuses a commit that does not exist, and a tag's own identifier", () => {
    refused({ environment: "staging", commit: "0".repeat(40) }, /There is no commit 0{40}/);
    refused({ environment: "staging", commit: commits.tag }, /There is no commit/);
  });

  it("refuses a commit that is not on the environment's branch", () => {
    refused({ environment: "staging", commit: commits.offBranch }, /is not on v2/);
    refused({ environment: "production", commit: commits.onV2 }, /is not on main/);
  });

  it("refuses version 1, which main holds until version 2 is merged", () => {
    refused({ environment: "production", commit: commits.v1 }, /holds no version 2 app/);
  });

  it("refuses an environment that is not one of the two", () => {
    for (const environment of ["", "prod", "Staging", "staging production"]) {
      refused({ environment, commit: commits.onV2 }, /must be staging or production/);
    }
  });

  it("refuses a run started from another branch than the environment's own", () => {
    for (const ref of ["refs/heads/main", "refs/heads/side", "refs/tags/v2", ""]) {
      refused({ environment: "staging", commit: commits.onV2, ref }, /is started from v2/);
    }
    refused(
      { environment: "production", commit: commits.onMain, ref: "refs/heads/v2" },
      /is started from main/,
    );
  });

  it("treats shell characters and workflow commands as text", () => {
    const marker = join(folder, "it-ran");
    for (const named of [
      `$(touch ${marker})`,
      `\`touch ${marker}\``,
      `${commits.onV2}; touch ${marker}`,
      `x" | touch ${marker} #`,
      "%0A::set-env name=A::b\n::add-mask::c",
    ]) {
      const asCommit = check({ environment: "staging", commit: named });
      expect(asCommit.status).toBe(1);
      // One line, one workflow command, and it is ours.
      expect(asCommit.said.trimEnd().split("\n")).toHaveLength(1);
      expect(asCommit.said.match(/::/g)).toHaveLength(2);
      refused({ environment: named, commit: commits.onV2 }, /must be staging or production/);
    }
    expect(existsSync(marker)).toBe(false);
  });
});
