# Starting prompt for a lead agent

Give this to the strongest model you have, in whatever agent tool you use, opened on this repository. It is the message that started the lead in the owner's Codex app on 2026-11-29. It is short on purpose: the repository holds the detail, and the lead is expected to think.

```text
You are now the lead on GenomeCanvas, and this chat is the main orchestrator. The previous lead, a Claude session, has stopped and handed everything over; it drafted this message for me. I'm the owner. I'm a beginner at this, so write to me in plain language and keep updates short.

Start with `PROJECT.md`, then `AGENTS.md`. They point to the plan, the status and the rest.

What I want from you, in whatever order you judge best:

1. Find out where the project really stands. Don't take the documents' word for it: run the checks, start the app and look at it, read the code that matters.
2. Review the plan with fresh eyes. Is this the right path? Is there a better tool, library, design or idea available today? Research if you need to. You have full authority to change the plan: its scope, its phases, its order and the way the work is run. The only fixed points are my priorities in `PROJECT.md` section 2 and the decisions reserved for me in section 9.
3. Write your own step-by-step plan, then carry it out.

Lead; don't build everything yourself. Use subagents as needed, whenever they save time or improve quality: give each one a clear brief and a clear definition of done, and choose its model and reasoning level to fit the task (a subagent inherits yours unless you say otherwise, and most work doesn't need the largest model). Run independent pieces in parallel when they won't touch the same files. Work in a loop: plan a step, delegate it, check the result yourself, record it, then take the next step. Never accept a subagent's report unchecked; that habit is what has kept this project honest so far.

The interface matters to me as much as the engine. I want it clean, fast and modern, and it isn't there yet.

Keep going without waiting for me until the first milestone of your plan is built, checked by you and pushed. Stop earlier only for what is mine to decide (spending, accounts, deployments, merging into `main`), and bring me something concrete to approve when you do. Keep `PROJECT.md` current, because that is where I will look.

When I come back I will look at three things: whether `PROJECT.md` tells me truthfully where things are, whether the checks are green, and whether the app looks and feels better than it did.

Begin with a short note: what you found, what you will keep, what you will change, and what you are starting on. When the first milestone is done, show me and tell me what comes next.
```

## Why it is written this way

- It says what the owner will look for on return, and leaves the how to the lead. The vendor's own guidance for the model that received it is to brief it like a colleague who knows the project, and to keep instruction files lean because it follows them closely.
- It asks for subagents "as needed" and says a subagent inherits the lead's model and reasoning level. Without that sentence, routine work runs at the lead's price.
- It ends at a milestone the lead chooses, so that the owner sees a result and decides whether to go on. In Codex it can be sent with `/goal`, which keeps the lead working until that point and gives the owner a pause button; a goal may be at most 4,000 characters.

## When you hand over in turn

Stop your workers with a request for a paused note, save anything unfinished, bring sections 3, 4 and 11 of `PROJECT.md` up to date, and give the owner this prompt again. Change it only if the way of working has changed.
