# 14. Test one sourced walkthrough early

Accepted 2026-11-30. Changes the delivery order proposed in the original plan, sections 5 and 6. Decisions 1, 3, 6 and 13 still apply.

## Why now

The local full atlas already displays 20,324 placed proteins in one draw call. A reader can search by name and restore a focus by link. The phone’s first view at handoff devoted nearly half its height to an open text panel. The full map displayed 14 labels in the remaining phone view and 61 on desktop. Clearing room for the reader’s subject has an immediate payoff.

The open product question is whether someone will reuse an explanation with traceable evidence. MolViewStories already offers interactive stories, examples, sharing and export. Building a full structure viewer before asking that question would delay the answer. [MolViewStories](https://molstar.org/mol-view-stories/) · [Sharing and export](https://molstar.org/mol-view-stories/docs/faq-troubleshooting.html)

## Decision

1. Start with the reading layout. Keep React, the existing searchable release and the current WebGL renderer. Use familiar browser controls and the existing combobox. Check its keyboard behaviour against the [W3C combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/). Add a component dependency only when a specific interaction justifies its cost. Extra motion has no role in the first reader task.
2. Use the typed focus command to build one short, authored Trail from evidence already in the release. Each step gets a stable identity, source reference and text equivalent. The link identifies the release and step. Resolve and validate it before displaying claims. Keep it usable without a model, account or hosted write service.
3. Ask readers to follow the Trail and show where the evidence came from. A technical replay and a successful reader session answer different questions. Retain the original demand test and stop rule for expansion.

## Trade-offs

The first walkthrough can explain only what the existing release supports. A disease mechanism or structural claim needs further evidence. User feedback can then justify the next slice of structures or relationships. The saved 2B work and the broad plan remain available. The renderer spike, a general command bar, molecular-scene export and model choice each have a later decision point.
