// The owner's rule about publishing, as code (docs/adr/0019-publishing-by-hand.md):
// nothing is published unless a person starts it. The test beside this file runs
// it over every workflow in the repository.
//
// It decides conservatively. Any secret but the run's own GITHUB_TOKEN, and any
// job that names an environment (which is how a job reaches that environment's
// secrets), counts as "can see a Cloudflare secret". A workflow that needs
// another secret one day has to start by hand, or change this rule on purpose.
import { parse } from "yaml";

type Mapping = Readonly<Record<string, unknown>>;

function isMapping(value: unknown): value is Mapping {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type Found = { readonly path: readonly string[]; readonly text: string };

/**
 * Every string anywhere inside a parsed document, with the keys that lead to it.
 * A list item goes by its name, or by its number without one.
 */
function strings(value: unknown, path: readonly string[] = []): Found[] {
  if (typeof value === "string") return [{ path, text: value }];
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => {
      const name = isMapping(item) && typeof item.name === "string" ? item.name : String(index);
      return strings(item, [...path, name]);
    });
  }
  if (isMapping(value)) {
    return Object.entries(value).flatMap(([name, item]) => strings(item, [...path, name]));
  }
  return [];
}

export function triggersOf(workflow: unknown): string[] {
  const on = isMapping(workflow) ? workflow.on : undefined;
  if (typeof on === "string") return [on];
  if (Array.isArray(on)) return on.map(String);
  return isMapping(on) ? Object.keys(on) : [];
}

function jobsOf(workflow: unknown): [string, Mapping][] {
  const jobs = isMapping(workflow) ? workflow.jobs : undefined;
  if (!isMapping(jobs)) return [];
  return Object.entries(jobs).filter((entry): entry is [string, Mapping] => isMapping(entry[1]));
}

/**
 * Where a secret other than GITHUB_TOKEN is read: an expression, an `if`, or
 * `inherit`. Each place is its keys joined by dots.
 */
export function secretReferences(workflow: unknown): string[] {
  const other = /\bsecrets\b(?!\s*\.\s*GITHUB_TOKEN\b)/i;
  return strings(workflow)
    .filter(({ path, text }) => {
      const key = path.at(-1);
      if (key === "secrets" && text === "inherit") return true;
      const expressions = key === "if" ? [text] : (text.match(/\$\{\{[\s\S]*?\}\}/g) ?? []);
      return expressions.some((expression) => other.test(expression));
    })
    .map(({ path }) => path.join("."));
}

export function canSeeCloudflareSecrets(workflow: unknown): boolean {
  return (
    secretReferences(workflow).length > 0 ||
    jobsOf(workflow).some(([, job]) => "environment" in job)
  );
}

/** Whether these permissions let a run start other workflows, this one's included. */
function canStartWorkflows(permissions: unknown): boolean {
  if (permissions === "write-all") return true;
  return isMapping(permissions) && permissions.actions === "write";
}

/** Every way the workflows, by file name, would let something publish unasked. */
export function workflowProblems(files: Readonly<Record<string, string>>): string[] {
  const problems: string[] = [];
  for (const [file, source] of Object.entries(files)) {
    const workflow: unknown = parse(source);
    const triggers = triggersOf(workflow);
    if (triggers.length === 0) problems.push(`${file}: no trigger could be read`);

    if (canSeeCloudflareSecrets(workflow)) {
      const others = triggers.filter((trigger) => trigger !== "workflow_dispatch");
      if (others.length > 0) {
        problems.push(
          `${file}: can see a Cloudflare secret, so it may only start by hand, but also starts on ${others.join(", ")}`,
        );
      }
    }

    // A run may start another workflow by hand with its own token, if allowed to.
    const permissions = isMapping(workflow) ? workflow.permissions : undefined;
    if (permissions === undefined) problems.push(`${file}: declares no permissions`);
    if (
      canStartWorkflows(permissions) ||
      jobsOf(workflow).some(([, job]) => canStartWorkflows(job.permissions))
    ) {
      problems.push(`${file}: may start other workflows (actions: write), a publication included`);
    }

    // What a person typed, or an event carried, reaches a shell only as a variable.
    for (const { path, text } of strings(workflow)) {
      if (path.at(-1) === "run" && text.includes("${{")) {
        problems.push(`${file}: a run step holds an expression; pass it through env instead`);
      }
    }
  }
  return problems;
}

/** The names GitHub reports checks under: each job's name, or its id without one. */
export function jobNames(source: string): string[] {
  return jobsOf(parse(source)).map(([id, job]) => (typeof job.name === "string" ? job.name : id));
}

/** The default of `required_checks` in infra/github/variables.tf. */
export function requiredChecks(terraform: string): string[] {
  const list = /variable\s+"required_checks"\s*\{[\s\S]*?default\s*=\s*\[([\s\S]*?)\n\s*\]/.exec(
    terraform,
  )?.[1];
  return [...(list ?? "").matchAll(/"([^"]*)"/g)].map((match) => String(match[1]));
}

export function requiredCheckProblems(terraform: string, ci: string): string[] {
  const required = requiredChecks(terraform);
  if (required.length === 0) return ["infra/github: no required checks could be read"];
  const names = new Set(jobNames(ci));
  return required
    .filter((check) => !names.has(check))
    .map((check) => `infra/github requires "${check}", which is not the name of a CI job`);
}
