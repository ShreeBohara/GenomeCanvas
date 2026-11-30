# Starting prompt for a worker

The lead fills this in for each step and starts a separate agent session with it, on a model chosen for the task (`PROJECT.md`, section 8). Keep it this short. The work order carries the detail; this prompt carries only what a newcomer most needs to hear twice.

```text
You are a worker on GenomeCanvas for one step: <step and title>. Carry out exactly one work order: `docs/build/briefs/<file>.md`.

Read `AGENTS.md` first; its hard rules bind you. Then read the work order in full, then what its "Read first" section names. `PROJECT.md` sections 1 to 3 are for orientation only.

<Two or three sentences: what this step is, and what it is for.>

Easy to get wrong here:
- <Three to six things, specific to this step. Not general advice.>

Done looks like: every item of the work order's "Done when" answered with the command and its output; `corepack pnpm check:all` exit 0; small commits on `v2`, pushed to `origin` only after the checks pass locally; and `docs/build/reports/<step>.md` committed, pushed and repeated as your final reply, its first line `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED` and its second the number of exit criteria passed.

Do not edit `PROJECT.md` or `docs/build/STATUS.md`. Do not touch pull requests, tags or any branch but `v2`.
```

## Notes for the lead

- Say what is already running or half-finished on the machine, and what the worker must leave alone.
- If the worker will share a checkout, say that nothing else is writing to it, and make sure that is true.
- A worker that reports `PARTIAL`, or that says it is waiting for something, has not finished. Read what it actually did before you verify or move on.
- Send findings from your verification back to the same worker. It has the context.
