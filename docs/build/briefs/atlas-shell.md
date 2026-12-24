# Work order · Atlas reading layout

Read PROJECT.md, AGENTS.md, plan §3.6, the 2E report, the release reader and existing browser tests. This is the first part of the atlas reading milestone. The reader should be able to find a protein, see where it sits, and understand what the map means even on a phone.

Build a map-first, editorial scientific atlas. Give the page a recognizable identity, clear typography, an immediately available protein search, a concise release-based overview, and a readable inspector. Give the categories and the focus evidence a deliberate visual hierarchy. Make access to the methods, limits, sources and missing proteins obvious without making a new visitor read an essay. Make supporting detail collapsible on phones, keep the search available, and make selected proteins discoverable on mobile and direct links. Dark and light themes both count. Keep the map itself the main visual, with ample space and restrained colours. No decorative filler, fake controls, invented data, decorative axes or outside services.

Own the browser app under apps/web/src, the browser interaction tests and, if needed, existing design tokens in packages/ui. Coordinate canvas container/layout, including label crowding on the full map. The engine worker owns packages/engine. You may edit index.html for matching metadata. Preserve existing capabilities and the typed focus command, keyboard, reduced motion, all fallback paths and data-driven assertions. Native HTML and existing dependencies preferred. If interaction tests need to change, operate the new UI and preserve their scientific assertions. Do not loosen assertions to get green.

Done when:

1. The desktop and narrow layouts give the map, search and selected protein a clear place. Inspect 1440 × 900 and 375 × 812 in light and dark.
2. A keyboard or touch user can find a protein, inspect its evidence and reach the supporting details. Reload and Back retain their meaning. Add a regression for the narrow layout.
3. Check relevant types, format and tests, and see one relevant regression fail before restoring it. Record the commands, results, and any work left for integration.
4. Commit the app changes and your own report, docs/build/reports/atlas-shell.md, on v2 in your assigned isolated clone. The lead integrates, repeats the complete checks, and pushes. No service setup or external publishing.

Cut additional shortcuts or ornament first. Preserve the truthful overview, phone layout, search and focus.
