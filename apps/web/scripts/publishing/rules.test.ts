// biome-ignore-all lint/suspicious/noTemplateCurlyInString: GitHub expressions are what these tests read
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  canSeeCloudflareSecrets,
  requiredCheckProblems,
  requiredChecks,
  secretReferences,
  triggersOf,
  workflowProblems,
} from "./rules.js";

const repository = new URL("../../../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, repository), "utf8");

const workflows: Record<string, string> = Object.fromEntries(
  readdirSync(new URL(".github/workflows/", repository))
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => [name, read(`.github/workflows/${name}`)]),
);

describe("this repository", () => {
  it("publishes nothing unless a person starts it", () => {
    expect(workflowProblems(workflows)).toEqual([]);
  });

  it("has its publishing workflow recognised as one that sees the secrets", () => {
    const seeing = Object.keys(workflows).filter((file) =>
      canSeeCloudflareSecrets(parse(workflows[file] ?? "")),
    );
    expect(seeing).toEqual(["deploy.yml"]);
    expect(triggersOf(parse(workflows["deploy.yml"] ?? ""))).toEqual(["workflow_dispatch"]);
  });

  it("requires only checks that CI has", () => {
    const terraform = read("infra/github/variables.tf");
    expect(requiredChecks(terraform)).toHaveLength(5);
    expect(requiredCheckProblems(terraform, workflows["ci.yml"] ?? "")).toEqual([]);
  });
});

// The wiring of deploy.yml that the request script's own tests cannot see.
describe("deploy.yml", () => {
  interface Step {
    readonly name?: string;
    readonly uses?: string;
    readonly run?: string;
    readonly env?: Readonly<Record<string, string>>;
    readonly with?: Readonly<Record<string, unknown>>;
  }
  interface Job {
    readonly needs?: string;
    readonly environment?: { readonly name: string };
    readonly steps: readonly Step[];
  }
  const deploy = parse(workflows["deploy.yml"] ?? "") as {
    readonly concurrency: { readonly group: string; readonly "cancel-in-progress": boolean };
    readonly jobs: { readonly request: Job; readonly deploy: Job };
  };
  const { request, deploy: publish } = deploy.jobs;

  it("checks the request first, in a job that can read no secret", () => {
    expect(Object.keys(deploy.jobs)).toEqual(["request", "deploy"]);
    expect(request.environment).toBeUndefined();
    expect(JSON.stringify(request)).not.toContain("secrets");
    expect(request.steps.map((step) => step.run).filter(Boolean)).toEqual([
      "sh .github/scripts/check-publish-request.sh",
    ]);
    // The workflow's own branch, not a commit someone named.
    expect(request.steps[0]?.with).toEqual({ "fetch-depth": 0, "persist-credentials": false });
    expect(publish.needs).toBe("request");
  });

  it("takes the environment and every file from the checked request", () => {
    expect(publish.environment?.name).toBe("${{ needs.request.outputs.environment }}");
    const checkouts = publish.steps.filter((step) => step.uses?.startsWith("actions/checkout@"));
    expect(checkouts.map((step) => step.with?.ref)).toEqual([
      "${{ needs.request.outputs.commit }}",
    ]);
    expect(JSON.stringify(publish)).not.toMatch(/inputs\.|github\.sha|GITHUB_SHA/);
  });

  it("lets a refusal stop the run", () => {
    expect(publish).not.toHaveProperty("if");
    expect(request).not.toHaveProperty("continue-on-error");
    const check = request.steps.find((step) => step.run?.includes("check-publish-request.sh"));
    expect(check).toBeDefined();
    expect(check).not.toHaveProperty("continue-on-error");
    expect(check).not.toHaveProperty("if");
  });

  // Anywhere else, the token would reach every install script.
  it("gives the token only to the steps that talk to Cloudflare", () => {
    const given = (step: string) =>
      ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"].map(
        (name) => `jobs.deploy.steps.${step}.env.${name}`,
      );
    expect(secretReferences(parse(workflows["deploy.yml"] ?? ""))).toEqual([
      ...given("Look for the Cloudflare secrets"),
      ...given("Upload the sample atlas release"),
      ...given("Deploy the Worker"),
    ]);
  });

  it("publishes to one environment at a time, never cancelling halfway", () => {
    expect(deploy.concurrency).toEqual({
      group: "deploy-${{ inputs.environment }}",
      "cancel-in-progress": false,
    });
  });
});

// The rule has to be able to say no.
describe("workflowProblems", () => {
  const manual = `
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  publish:
    runs-on: ubuntu-24.04
    environment: staging
    steps:
      - env:
          TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
        run: echo
`;
  const on = (trigger: string) => manual.replace("  workflow_dispatch:", `  ${trigger}`);

  it("accepts a workflow that sees the secrets and starts only by hand", () => {
    expect(workflowProblems({ "a.yml": manual })).toEqual([]);
  });

  it.each([
    "push:",
    "pull_request:",
    "pull_request_target:",
    "schedule:\n    - cron: '1 2 * * *'",
    "workflow_run:\n    workflows: [CI]",
    "workflow_call:",
    "repository_dispatch:",
    "release:",
  ])("refuses it when it also starts on %s", (trigger) => {
    const problems = workflowProblems({ "a.yml": on(`workflow_dispatch:\n  ${trigger}`) });
    expect(problems).toEqual([expect.stringContaining(`also starts on ${trigger.split(":")[0]}`)]);
  });

  it("reads the short forms of `on`", () => {
    const list = manual.replace("on:\n  workflow_dispatch:", "on: [push, workflow_dispatch]");
    expect(workflowProblems({ "a.yml": list })).toEqual([expect.stringContaining("on push")]);
  });

  it.each([
    ["an environment alone", "    environment: staging\n    steps: []"],
    ["a secret in an expression", "    env:\n      T: ${{ secrets.ANY_NAME }}\n    steps: []"],
    ["a secret in an `if`", "    if: secrets.ANY_NAME != ''\n    steps: []"],
    ["all secrets at once", "    env:\n      T: ${{ toJSON(secrets) }}\n    steps: []"],
    ["a secret by index", "    env:\n      T: ${{ secrets['A'] }}\n    steps: []"],
    ["inherited secrets", "    uses: ./.github/workflows/b.yml\n    secrets: inherit"],
  ])("counts %s as seeing the secrets", (_name, job) => {
    const source = `on: push\npermissions: {}\njobs:\n  x:\n${job}\n`;
    expect(workflowProblems({ "a.yml": source })).toEqual([
      expect.stringContaining("can see a Cloudflare secret"),
    ]);
  });

  it("lets a push use the run's own token", () => {
    const source =
      "on: push\npermissions: {}\njobs:\n  x:\n    env:\n      T: ${{ secrets.GITHUB_TOKEN }}\n";
    expect(workflowProblems({ "a.yml": source })).toEqual([]);
  });

  it("refuses a workflow that may start another one", () => {
    const source = "on: push\npermissions:\n  actions: write\njobs: {}\n";
    expect(workflowProblems({ "a.yml": source })).toEqual([
      expect.stringContaining("actions: write"),
    ]);
    const job = "on: push\npermissions: {}\njobs:\n  x:\n    permissions: write-all\n";
    expect(workflowProblems({ "a.yml": job })).toHaveLength(1);
  });

  it("refuses an expression inside a run step", () => {
    const source = manual.replace("run: echo", "run: echo ${{ inputs.commit }}");
    expect(workflowProblems({ "a.yml": source })).toEqual([expect.stringContaining("through env")]);
  });
});

describe("requiredCheckProblems", () => {
  const ci = "jobs:\n  a:\n    name: First (one, two)\n  second: {}\n";
  const terraform = (...names: string[]) =>
    `variable "required_checks" {\n  type = list(string)\n  default = [\n${names
      .map((name) => `    "${name}",`)
      .join("\n")}\n  ]\n}\n`;

  it("accepts job names, and the id of a job without one", () => {
    expect(requiredCheckProblems(terraform("First (one, two)", "second"), ci)).toEqual([]);
  });

  it("names a check that no job reports", () => {
    expect(requiredCheckProblems(terraform("First (one)"), ci)).toEqual([
      'infra/github requires "First (one)", which is not the name of a CI job',
    ]);
  });

  it("does not pass when it can read no check at all", () => {
    expect(requiredCheckProblems("", ci)).toHaveLength(1);
  });
});
