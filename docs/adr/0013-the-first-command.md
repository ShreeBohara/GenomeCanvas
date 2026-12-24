# 13. The first command: `focus`, validated against the release, carried in the address

Status: Accepted, 2026-11-29 (step 2E)

## Context

Decision record 6 makes a typed command vocabulary the centre of the design:
every change to what the reader sees is a command, validated against the
release before a pure reducer applies it, and saying what, never how. Version 1
applied whatever entity identifier arrived. Step 2E is the first step with
something to command: the app now shows the real proteome and a reader can find
and focus a protein. The choices below are the first stone; the rest of the
vocabulary (select, layout, lens, filter and so on) and Trails come in Phase 5.

## Decision

1. **One member so far.** `Command = { type: "focus"; entity: EntityId }`, in
   `packages/protocol/src/commands.ts`. The state it controls is
   `ViewState = { focus: EntityId | null }`, initially `{ focus: null }`.
2. **Validation is against the loaded release, and returns the refusal.**
   `validateCommand(input: unknown, catalogue)` accepts anything, because
   commands will arrive from links, keys, clicks, the Guide and outside
   assistants. It refuses, with a typed reason, something that is not a command,
   a type the vocabulary lacks, an identifier that is not one (`parseEntityId`),
   and an identifier the release does not hold. Only the release knows what
   exists, so the vocabulary asks it through a `Catalogue`; a release holds
   proteins only, so any other kind is "not in this release". A command whose
   identifier cannot be checked yet, because the names have not arrived, is not
   applied until they have.
3. **The reducer is pure.** `reduce(state, command)` has no browser, renderer or
   clock, and returns the same object when nothing changes. `dispatch` is
   validate-then-reduce; a refused command leaves the state exactly as it was.
4. **One path, through the address.** A search result, a click on a point,
   Enter on the map's centre and a link all produce the same command. An
   interaction validates it first, so a refusal goes back to the caller and the
   reader without touching history; a valid one is written to the address
   (`?focus=P04637`), pushing a history entry. The view is then always the
   reducer applied to the address's command after validation. So any state is a
   link, reloading restores it, and the browser's Back undoes a focus. Nothing
   else changes what is focused.
5. **The empty address is the initial state.** Back to an address without a
   command gives `{ focus: null }`. There is no "unfocus" command yet: leaving a
   focus is going back, as in any page history. Phase 5's undo, redo and Trails
   generalise this: the state is the reduction of a sequence of commands.
6. **The engine decides how.** The view asks the engine to bring a row into
   view (`Atlas.focusRow`). It centres the protein in the part of the map the
   panel leaves uncovered, zooms in only if it is further out than six times the
   whole-map zoom, and moves there in 360 ms, or jumps when the system asks for
   reduced motion. No camera pose is part of the command.
7. **A protein without a position can be focused.** The command is valid; the
   engine reports that it cannot bring the row into view, the camera stays, and
   the reader is told why, in the release's own sentence, with a way to the
   same gene's placed protein where the release names one.

## Alternatives rejected

- **Validating only identifiers that arrive by link.** Every origin is checked
  the same way; a search result that is always valid today may not be when the
  Guide produces commands.
- **Keeping the focus in component state and mirroring it into the address.**
  Two sources of truth, and Back would need its own handling. With the address
  as the only carrier, there is one path.
- **An explicit `unfocus` or `clear` command now.** Not needed while Back and
  the empty address do the job; it belongs with undo in Phase 5.
- **Putting the camera in the address.** A link would replay differently on
  every screen size, which is what decision record 6 rules out.

## Consequences

- Adding a command means adding a member to the union, a validation case, a
  reducer case and a way to carry it in the address; nothing may change the view
  outside that path.
- Until the names arrive, a point cannot be clicked into a command: it has no
  identifier yet. This is deliberate; nothing is shown before the names arrive.
- The address carries one command. A sequence of commands (a Trail) needs a
  stored form and a short identifier, Phase 5's work.
