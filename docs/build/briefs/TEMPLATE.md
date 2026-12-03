# Work order <step>: <title>

**<Phase and step.>** <Two or three sentences: what exists, what this step adds, what follows it.>

## Goal

<What is true when this is done, in terms a reader of the product would recognise. One paragraph. If version 1 or an earlier step got this wrong, say how.>

## Read first

1. `AGENTS.md`. <Name the rules this step lives by.>
2. `PROJECT.md`, sections 1 to 3, and <the earlier reports this step builds on>.
3. In `Documents/genomecanvas-2.0-plan.md`: <only the sections that matter>.
4. <Decision records, format documents and code the worker will change.>

## Decisions already taken

<What the worker must not reopen, each with its reason. If one turns out to be wrong, the report says why.>

## What to build

<Lettered sections. State outcomes and constraints, not implementations. Where a choice needs evidence, ask for the measurement and the alternatives tried. Say what must never happen.>

## Constraints

<Budgets, downloads allowed, files that must not change, tools that may not be installed.>

## Not in scope

<What belongs to other steps. Be explicit; workers are eager.>

## Done when

Give the command and the last lines of its output for each.

1. In a fresh clone: install, then `corepack pnpm check:all`, exit 0.
2. <One criterion per thing that matters, each answerable with evidence.>
3. At least <n> mutations, each seen to fail and then restored. They must include: <the faults this step exists to prevent>.
4. The tree is clean, the commits are small, and CI is green for the last pushed commit, with its run ID.

## How to work

Decide and document; do not stop to ask. Where the data disagrees with the plan or with this order, the data wins: say what you found. If something needs the owner, mark that one item blocked, write the exact commands, and finish the rest.

If the step runs long, cut in this order and report `STATUS: PARTIAL`: <first to go>, then <next>. Do not cut <what is essential>.

## Report

Write `docs/build/reports/<step>.md` in the format of the earlier reports, with a section on what was learned, commit it, push, and reply with the same text. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
