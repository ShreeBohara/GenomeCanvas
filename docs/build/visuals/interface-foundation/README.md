# The interface's foundation, before and after

Pictures of the full edition taken with headless Chromium by `apps/web/scripts/capture-interface.mjs`. The "before" pictures were taken on `ed73763`, where the step began. The "after" pictures were taken on the branch once `v2` (at `7ea08f9`) had been merged into it. Desktop pictures are 1440 × 900 at a pixel ratio of 1, and phone pictures are 375 × 812 at a pixel ratio of 2. Each pair shows the same state: the whole map, p53's page, and the first step of the walkthrough about p53 and titin.

| View | Before | After |
|---|---|---|
| Map, desktop light | [Before](before/map-desktop-light.webp) | [After](after/map-desktop-light.webp) |
| Map, desktop dark | [Before](before/map-desktop-dark.webp) | [After](after/map-desktop-dark.webp) |
| Map, phone light | [Before](before/map-phone-light.webp) | [After](after/map-phone-light.webp) |
| Map, phone dark | [Before](before/map-phone-dark.webp) | [After](after/map-phone-dark.webp) |
| p53's page, desktop light | [Before](before/p53-page-desktop-light.webp) | [After](after/p53-page-desktop-light.webp) |
| p53's page, desktop dark | [Before](before/p53-page-desktop-dark.webp) | [After](after/p53-page-desktop-dark.webp) |
| p53's page, phone light | [Before](before/p53-page-phone-light.webp) | [After](after/p53-page-phone-light.webp) |
| p53's page, phone dark | [Before](before/p53-page-phone-dark.webp) | [After](after/p53-page-phone-dark.webp) |
| Walkthrough, desktop light | [Before](before/walkthrough-desktop-light.webp) | [After](after/walkthrough-desktop-light.webp) |
| Walkthrough, desktop dark | [Before](before/walkthrough-desktop-dark.webp) | [After](after/walkthrough-desktop-dark.webp) |
| Walkthrough, phone light | [Before](before/walkthrough-phone-light.webp) | [After](after/walkthrough-phone-light.webp) |
| Walkthrough, phone dark | [Before](before/walkthrough-phone-dark.webp) | [After](after/walkthrough-phone-dark.webp) |

[The development page of shared pieces](pieces.webp), in both themes side by side, with the tooltip open in each. Only the development server serves it.

## What changed between the pictures

- **The frame.** On the map, the masthead becomes a floating bar holding the mark, the search and the theme switch. "Homo sapiens" beside the wordmark is gone; the page's title still says "Human proteome". On p53's page, a slim bar holds the mark, the way back to the map, the search and the theme switch. On a phone the search takes a second row of that bar, so the page's content starts lower than before.
- **Type.** The interface is set in IBM Plex Sans, identifiers and counts in IBM Plex Mono, and the region names on the map in IBM Plex Sans Condensed. p53's title, the coordinate labels and UniProt's own function text are set in Newsreader. Section headings on p53's page and the walkthrough's question move from Georgia to Plex Sans. The type comes in two weights, regular (400) and semibold (600).
- **Neutrals.** Decision 18 asks for neutral surfaces with ink as the one accent, so the role colours are the only hues on screen. The old palette's warm, slightly green off-white and near-black become grey neutrals with no hue of their own. The role colours are unchanged.
- **Not this step's changes.** The region names differ because `v2`'s readable names arrived between the two sets of pictures. The map itself is drawn by `v2`'s engine in the after pictures.

Nothing else moved: the map, its key, its notes, the walkthrough's panel and p53's page keep their layout.
