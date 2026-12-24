STATUS: DONE
9 of 9 exit criteria passed. Branch `worktree-agent-a387bafddfb267c15`; the last commit before this report is `69b217f`. Nothing was pushed.

Every screen now sits in one frame: a skip link, then a header with the GenomeCanvas mark, the search and a theme button, then the main content. On the map the header is a floating command bar. On the protein page and on the page for an unknown address it is a slim bar that also leads back to the map. The interface is set in IBM Plex Sans, the region names on the map in IBM Plex Sans Condensed, identifiers and counts in IBM Plex Mono, and the protein's name and UniProt's own prose in Newsreader. All seven type files come from our own origin, and text never goes invisible while they load. The map's first view downloads 83,432 bytes of type. Colours, the type scale, spacing, radii, elevation, motion and stacking layers are tokens in `packages/ui`, in both themes, and Tailwind's theme reads every kind of them. The neutrals are grey and ink is the one accent, so the ten role colours, which are unchanged, are the only hues on screen. A unit test fails if any text-on-surface pair the app uses drops below AA in either theme. The theme follows the system until the reader presses the theme button, and the choice survives a reload. The six shared pieces the next steps need (floating panel, phone sheet, 44 px icon button, disclosure, tooltip, value-kind marker) work by keyboard and by touch, and a development-only page shows them in both themes. `styles.css` is split into frame, map and walkthrough stylesheets, beside the protein page's own. Of the 160 rules in `v2`'s `styles.css`, 134 are unchanged, and the other 26 are listed below. `v2` was merged in twice, as the lead asked. This step's label typeface made one of the engine's browser tests flaky, and this report explains the four-line change to that test.

## Exit criteria

### 1. Every check

`export COREPACK_ENABLE_DOWNLOAD_PROMPT=0 GC_DEV_PORT=5183 GC_PREVIEW_PORT=4183; corepack pnpm check:all` exited 0 on `69b217f`, the last commit before this report, in 177 s. Its parts printed:

- Biome: "Checked 244 files … No fixes applied. Found 4 infos." The four infos are `lint/style/useTemplate` in `tools/map-shape-study/run.mjs`. That file predates this step and is untouched by it.
- Unit tests: protocol "113 passed (113)", ui "37 passed (37)", engine "104 passed (104)", query "146 passed (146)", web "162 passed (162)".
- "First-load JavaScript: 119.3 KB gzip, within the 150.0 KB budget."
- ruff "All checks passed!"; mypy "Success: no issues found in 94 source files"; pytest "272 passed in 28.68s"; "dictionary.md is up to date".
- The sample build: "checks: 61 passed, 0 failed".
- Browser tests: "157 passed (2.0m)", none flaky, none failed. Among them, the engine's context-loss test (see "Merging `v2`") passed.

The test lines quoted under criteria 4 to 6 are from this run.

The same command had exited 0 on three commits before: on `cad4739` in 173 s ("157 passed (1.9m)"), on `2d6466a` in 187 s ("157 passed (2.1m)") and on `c3af92c` in 246 s ("157 passed (2.8m)").

### 2. Pictures

The pictures and a page pairing them are in `docs/build/visuals/interface-foundation/`:

- `before/`: 12 pictures, taken on `ed73763` before any change.
- `after/`: 12 pictures of the same states, taken from the tree with `v2` merged in at `7ea08f9`. The app's code then was that of `2d6466a`. The two commits after it, `c3af92c` and `69b217f`, add the Tailwind mapping and its test. They change no style the screens use: the main stylesheet built from `69b217f` is the one built from `2d6466a`, byte for byte, once `var(--spacing)` is written `var(--gc-space-1)`, and both are 0.25rem (criterion 7).
- `pieces.webp`: the development page, both themes side by side, with the tooltip open in each.
- `README.md` links each before picture to its after picture and says what changed.

Each set covers the whole map, p53's page and the walkthrough's first step, at 1440 × 900 (pixel ratio 1) and 375 × 812 (pixel ratio 2), in both themes. They were taken on the full edition with headless Chromium:

```text
corepack pnpm release:local:full
VITE_RELEASE_BASE_URL=/release/atlas-full/ corepack pnpm --filter @genomecanvas/web run build
cd apps/web && corepack pnpm exec vite preview --port 4183 --strictPort   # stopped afterwards
node scripts/capture-interface.mjs http://localhost:4183 <folder>
  captured map-desktop-light … captured walkthrough-phone-dark   (12 lines)
node scripts/capture-interface.mjs http://localhost:5183 <folder> --pieces   # dev server, stopped afterwards
  captured pieces
```

The PNGs were converted with `cwebp -q 82`. I looked at every pair side by side, at both sizes and in both themes, and at the pieces page. What I saw:

- **Map.** The masthead is now the floating bar: mark, search, theme. "Homo sapiens" is gone from beside the wordmark; the title still reads "Human proteome". The title, the counts, the key, its numbers and the notes read as before, in the new type. The region names are condensed. The names themselves and the drawing of the map differ because `v2`'s readable names and engine arrived between the two sets. That is not this step's change.
- **p53's page.** The slim bar holds the mark, "Find in current atlas", the search and the theme. The title is in Newsreader, the section headings in Plex Sans, and UniProt's function text in Newsreader. On a phone the search takes a second row of the bar, so the page's content starts about 50 px lower than before.
- **Walkthrough.** The question is in Plex Sans instead of Georgia. The steps, the evidence marks, the buttons and the panel's layout are unchanged.
- **Phone map bar.** At 375 px the search's placeholder is cut to "Find a gene, protein or ac…". The map screen step turns the search into the command bar, so I left the wording to it.

Nothing on any screen changed meaning. Every number in the after pictures matches the before picture of the same state: 20,324 of 20,429 mapped, the ten role counts, 105 unplaced, 135 groups, 393 amino acids, p53's identifiers and edition.

### 3. The AA test, broken and restored

The test is `keeps every text colour at AA on every surface, in the %s theme` in `packages/ui/src/tokens.test.ts`. It reads both themes from `tokens.css`. Each of `--gc-text`, `--gc-text-muted` and `--gc-accent` must reach 4.5:1 on each of `--gc-bg`, `--gc-surface` and `--gc-surface-hover`. Six other pairs the app uses must reach 4.5:1 too: ink buttons (`--gc-on-accent` on `--gc-accent`), the chosen search result (`--gc-text` and `--gc-text-muted` on `--gc-surface-selected`) and three pairs on the structure plate. Neighbouring tests hold focus rings and control edges at 3:1 on every surface. They also hold every role colour at 3:1 on the map (`--gc-bg`) and on the key (`--gc-surface`).

Darkened, then restored, with `corepack pnpm --filter @genomecanvas/ui exec vitest run`:

```text
MUTATION A: light --gc-text-muted #545c64 -> #7c848b
  × keeps every text colour at AA on every surface, in the light theme
  AssertionError: --gc-text-muted on --gc-bg: expected 3.5093477675111084 to be greater than or equal to 4.5
  Tests  1 failed | 29 passed (30)
MUTATION B: dark --gc-surface-hover #20252a -> #4a535a   (a surface lightened)
  AssertionError: --gc-text-muted on --gc-surface-hover: expected 3.4039161938808538 to be greater than or equal to 4.5
  AssertionError: --gc-control-border on --gc-surface-hover: expected 1.8458766863840048 to be greater than or equal to 3
  Tests  2 failed | 28 passed (30)
RESTORED: Tests  30 passed (30)
```

The package had 30 tests then. The six type tests and the Tailwind test came later, which makes the 37 above. The same kind of change also fails the browser audits; see M6 under criterion 8.

### 4. Fallback type when the font files are blocked, and the first view's type bytes

`apps/web/e2e/frame.spec.ts`, "shows text in a fallback face while the typefaces are held back, and after they fail". The test holds every `.woff2` request. While `document.fonts.status` is still `"loading"`, it requires the wordmark's text to be drawn: the picture of its box must change when the text is made transparent. It then refuses the held requests. Once the fonts settle with at least one face in `error`, the text must still be drawn. Every face must declare `font-display: swap`. Playwright's own screenshots wait for web fonts, so the test takes its pictures through Chromium's `Page.captureScreenshot`.

```text
✓  41 [chromium] › e2e/frame.spec.ts:172:3 › type › shows text in a fallback face while the typefaces are held back, and after they fail (642ms)
```

With `font-display: block` in `fonts.css` the test fails at the first look: `expect(await isDrawn(page, word)).toBe(true)`, received `false` (M5 below).

The bytes are measured by two tests, at 1440 × 900 and 375 × 812. Each opens the map, waits until the region names show and `document.fonts.ready`, and sums `encodedBodySize` over the `.woff2` resources. The limit is 100,000 bytes:

```text
map first view, desktop: 83432 bytes of type  (IBMPlexSans-SemiBold 22736, IBMPlexSans-Regular 21300, IBMPlexMono-Regular 17544, IBMPlexSansCondensed-SemiBold 21852)
map first view, phone: 83432 bytes of type    (the same four files)
✓  42 … loads at most 100 KB of type for the map's first view on a desktop (351ms)
✓  43 … loads at most 100 KB of type for the map's first view on a phone (298ms)
```

Before this step the app used system faces and downloaded no type at all. A protein page that is opened directly downloads 126,272 bytes. It skips the condensed face and adds Newsreader regular (22,480) and italic (24,340) and Plex Mono semibold (17,872). That page is not the app's first view, but it is over the 100 KB the order sets for one. "What was learned" gives ways to trim it.

### 5. Accessibility audits in both themes, with the frame

Every audit now runs with the frame on the page. These ran in both themes and found no violations:

- `atlas.spec.ts`: the map with every panel open. This audit ran in one theme before; it now runs in light and dark.
- `trail.spec.ts`: the desktop walkthrough with a step's evidence open, now in light and dark, plus the existing phone audit in dark.
- `protein-page.ts`: p53's page at desktop and phone sizes in both themes. These existed; the slim bar is now part of what they audit.
- `frame.spec.ts`, new: the map when the reader picks dark on a light system, and light on a dark system, with the search list open. Also the page for an unknown address, in both themes.

```text
✓   9 … atlas.spec.ts:152:3 › passes an automated accessibility audit in the light theme, with every panel open (922ms)
✓  10 … atlas.spec.ts:152:3 › passes an automated accessibility audit in the dark theme, with every panel open (638ms)
✓  38 … frame.spec.ts:146:5 › the theme › passes the accessibility audit when the reader picks dark on a light system (456ms)
✓  39 … frame.spec.ts:146:5 › the theme › passes the accessibility audit when the reader picks light on a dark system (444ms)
✓  40 … frame.spec.ts:159:3 › the theme › passes the accessibility audit on the page for an unknown address, in both themes (343ms)
✓ 156 … trail.spec.ts:433:3 › passes a light-theme desktop accessibility audit with step evidence open (533ms)
✓ 157 … trail.spec.ts:433:3 › passes a dark-theme desktop accessibility audit with step evidence open (600ms)
```

Mutation M6, dark muted text at 3:1, fails the dark audits of the map, the walkthrough and the reader's dark pick, while their light twins pass. So each audit really runs in its own theme. The page for an unknown address passed under M6 because it sets no text in the muted colour.

### 6. Keyboard: the skip link

`frame.spec.ts`, "Tab reaches the skip link first, and it moves focus into the main content", runs on `/` and on an unknown address. From page load, one Tab must focus the skip link ("Skip to the map", "Skip to the message"), wholly inside the viewport. Enter must focus `main`. The address's fragment must stay empty, because the address holds the view's state. The next Tab must land inside `main`. The same test requires one `banner`, one `navigation` named GenomeCanvas and one `main`, and a mark that links home.

```text
✓  33 [chromium] › e2e/frame.spec.ts:64:5 › landmarks and the skip link › /: Tab reaches the skip link first, and it moves focus into the main content (282ms)
✓  34 [chromium] › e2e/frame.spec.ts:64:5 › landmarks and the skip link › /no-such-page: Tab reaches the skip link first, and it moves focus into the main content (143ms)
```

M1 (the link no longer moves focus) and M2 (the link placed after the bar) each fail both cases. The protein page already moved focus to its title on load before this step, and `protein-page.ts` already required it, so a reader there starts inside `main`; `frame.spec.ts` checks that this still holds inside the frame. `protein-page.ts` walks the bar backwards from the page by Shift+Tab: "Link to this edition", the theme button, the search, "Find in current atlas".

### 7. First-load JavaScript, before and after

`corepack pnpm build && corepack pnpm budget`, sample edition:

| Tree | First-load JavaScript (gzip) |
|---|---|
| `ed73763`, where this step began | 116.9 KB |
| `b8dddb2`, the last commit before the first merge | 118.0 KB (index 117.6, runtime 0.4) |
| `v2` alone at `7ea08f9` | 118.3 KB (index 117.8, runtime 0.4) |
| this branch at `69b217f` (`v2` merged) | 119.3 KB (index 118.9, runtime 0.4) |

I measured `ed73763`, `v2` and `b8dddb2` in temporary detached checkouts, removed afterwards. This step adds 1.0 KB gzip to `v2`'s first load, for the frame, the theme store, the icon button and the icons. The other five pieces are not in the production build at all yet, because only the development page imports them. Their styles are, in `frame.css`: the main stylesheet grows from 7,148 to 9,056 bytes gzip (`gzip -9 -c <file> | wc -c` for both) with the frame, the pieces, the tokens and the `@font-face` rules. The development page never ships: `frame.spec.ts` asks the production preview for `/dev/pieces` and gets the page for an unknown address. A search of `69b217f`'s built `apps/web/dist` for "Shared pieces", "dev/pieces", "DevPiecesPage", "Written by AI" and "Show less of" finds no file; "Dark theme" and "Skip to the map" are found, in the entry script. The type files are not JavaScript; criterion 4 gives their bytes.

At `c3af92c` the main stylesheet also carried 13 utilities and three `@property` rules that no screen uses. The Tailwind test then sat in `apps/web/src`, and the app's Tailwind build reads every file under `apps/web` for class names, tests included. `69b217f` moves the test beside the sheet in `packages/ui`. I built `2d6466a` again in a temporary checkout, since removed, and compared the stylesheets. The main stylesheet built from `69b217f` has the same 432 rules as `2d6466a`'s and matches it byte for byte once `var(--spacing)` is written `var(--gc-space-1)`. The protein page's two stylesheets are identical.

The budget printed 119.4 KB on `cad4739`, `2d6466a` and `c3af92c`, and 119.3 KB on `69b217f`, though no script changed. In bytes these are 119,352 on `c3af92c` and 119,347 on `69b217f`, either side of 119,350, where the printed figure rounds up. I built `c3af92c` again in a temporary checkout, since removed: its entry script was again `index-BDpiGXmr.js`, so the build is deterministic. Against `69b217f`'s it differs in 40 bytes, all in the hashed names of three lazy chunks. Vite 8.3.8 adds the names of a chunk's stylesheets to that chunk's hash (`augmentChunkHash` in its `vite:css-post` plugin). So a change to the main stylesheet renames the entry, then every chunk that imports from it, and the entry carries their new names. `engine` and the runtime import nothing from the entry and kept their names.

### 8. Mutations

Fourteen mutations, each seen to fail and then restored. A to D and the first run of E were on the tree before the merges. They touch only `packages/ui` and the sheet, which `v2` did not change. M1 to M6 ran on `908dd69` (after the first merge) through a scratch script. For each one, the script edited the file, rebuilt the web app, ran the named browser tests and restored the file with `git restore`. It printed "tree after restoring: clean" after each batch. E was run again on `69b217f`, with the script as it is committed, against `corepack pnpm dev` on port 5183, stopped afterwards. F and G ran on `c3af92c`, with the test in `apps/web`, and again on `69b217f` after the test moved to `packages/ui`, with the same failures.

| | Mutation | What failed | Restored |
|---|---|---|---|
| A | light `--gc-text-muted` darkened to `#7c848b` | AA test, light: muted on page 3.51 < 4.5 | 30 passed |
| B | dark `--gc-surface-hover` lightened to `#4a535a` | AA test, dark: 3.40 < 4.5; control edge 1.85 < 3 | 30 passed |
| C | first face `font-display: swap` → `block` | `fonts.test.ts`: "shows fallback text at once and swaps when a face arrives", expected 'block' to be 'swap' | 36 passed |
| D | one byte appended to `IBMPlexMono-Regular-Latin1.woff2` | `fonts.test.ts`: "serves only files copied unchanged …", digest `a3d643a7…` ≠ `e8993d94…` | 36 passed, the file re-copied by `fetch-fonts.mjs` |
| E | the sheet's after-drag reset removed from `onPointerDown` | `check-pieces.mjs`: "FAIL the first tap after a drag still moves the sheet", "19 of 20 passed", exit 1 | 20 of 20, exit 0 |
| M1 | the skip link no longer focuses `main` | both skip-link tests: `getByRole('main')` expected focused, received inactive | clean |
| M2 | the skip link moved after the bar | both skip-link tests: the skip link expected focused, received inactive | clean |
| M3 | `key={themeChanges}` removed, so a picked theme no longer redraws the map | theme test: `canvas[data-before-theme]` expected 0, received 1 | clean |
| M4 | the early script reads the kept theme but does not apply it | theme test, after reload with the app's script blocked: `data-theme` expected "dark", received undefined | clean |
| M5 | `font-display: block` in `fonts.css` | fallback test: `isDrawn` expected true, received false while loading | clean |
| M6 | dark `--gc-text-muted` → `#5d656b` (3:1) | the dark map audit, the dark walkthrough audit and "picks dark on a light system"; their light twins passed | clean |
| F | the durations mapped as `--duration-*` again, as before `c3af92c` | `tailwind.test.ts`: "duration-fast is generated: expected -1 to be greater than or equal to 0" | 1 passed |
| G | `--z-index-bar` pointed at the float layer | `tailwind.test.ts`: "z-bar: expected '.z-bar {…' to contain 'var(--gc-layer-bar)'" | 1 passed |

E's check first found a real bug, not a planted one: after a finger dragged the sheet's handle, the next tap did nothing. A drag sends no click, so the flag that swallows the click after a drag was never cleared. The handle now clears it on the next press or key. F is a real bug too: the first mapping of the durations into Tailwind produced no utilities, and nothing noticed until I compiled the theme to check this report.

### 9. Tree and commits

`git status --short` printed nothing after the report was committed. The branch's own commits since `ed73763`, oldest last:

```text
69b217f Test the Tailwind mapping beside the token sheet, outside the app
c3af92c Map every kind of token into Tailwind's theme, and test it
2d6466a Check the shared pieces by keyboard and touch from a script
cad4739 Picture the three screens after the redesign, beside the before set
e3fa071 Merge v2 again: the rest of the map engine step
908dd69 Compare only the GPU's drawing when the map's context comes back
a75f577 Document the page of shared pieces beside the development switches
09438de Read the drawn map from the engine's state, as v2 does
f4689a5 Merge v2: readable region names and the engine's section A
b8dddb2 Let the capture script picture the page of shared pieces
ba1c8a9 Show the shared pieces on a development-only page
470cc74 Test the frame's landmarks, skip link, theme and type in a browser
3d68659 Put every screen in one frame and split the stylesheet by screen
81486b2 Set the protein page in the new type and plate tokens
c631243 Add the shared pieces screens are built from
d4eccc8 Follow the system's theme unless the reader picks one
0a720bb Add a surface for the chosen row, with its contrast tested
429b76e Keep vendored typefaces and their licences byte for byte
5462b21 Serve IBM Plex and Newsreader from our own origin
43f9a1a Set the instrument's neutrals, scales and motion as tokens
fef5c45 Capture the map, p53 page and walkthrough before the redesign
```

This report is committed on top of them. Nothing was amended, rebased or reset, and both merges are ordinary merge commits. The largest commit is `3d68659` (+882 −644). It deletes the 487 lines of `styles.css`, moving their rules into the three new sheets, and it puts the screens in the frame in the same commit. The masthead's rules could not leave `styles.css` without the masthead leaving the screens, so the two went together.

## Merging `v2`

- **First merge, `f4689a5`** (`v2` at `c3d3372`: readable region names and the engine's section A). The only conflict was `apps/web/src/styles.css`, which this branch deletes and `v2` had added three cursor rules to. The rules moved into `map.css` after `.map-drawing`, unchanged. `atlas.spec.ts`, `loading.spec.ts` and `trail.spec.ts` merged without conflict markers. They keep `v2`'s behaviour: the map's state is read through `canvas.mapState()`, and this branch's audits loop over both themes. This branch's own new code still read a `data-instances` attribute that `v2`'s engine no longer writes. `09438de` makes `frame.spec.ts` and the capture script read the engine's state as `v2` does. I then rebuilt the full edition with `corepack pnpm forge:full`: exit 0 in 227.6 s, "first paint: points file 183877 bytes, target 200000 (92%)".
- **The engine test that went flaky, `908dd69`.** After the first merge, `map-engine.spec.ts:329` ("draws the same proteins at the same places after the GPU is taken away and given back, without reloading") failed in 8 of 20 runs on this branch (`--repeat-each 20`). In a detached checkout of `v2` with the same build it passed 20 of 20. The difference was always one pixel, canvas (660, 290), blue 202 before and 201 after. That pixel lies inside the label of the region name "…ransport", beside a dot; labels are page text over the canvas, on a 90 % opaque background. In this branch the names are set in Plex Sans Condensed, so the labels sit differently than on `v2`. A second picture after the restore always equalled the first, so nothing was still moving. With the labels hidden, the canvas was identical in 20 of 20 runs. The test is about what the GPU draws, so it now hides `.group-label` while it takes its two pictures: four lines, a three-line comment and one `addStyleTag`. Then it passed 20 of 20. This is the engine step's test file. The lead should confirm the change keeps what the test meant.
- **Second merge, `e3fa071`** (`v2` at `7ea08f9`, which includes `8cd4b30`, the rest of the map engine step). The only conflict was `docs/commands.md`. I kept `v2`'s frame-time line, then this branch's line on the pieces page. `map-engine.spec.ts` merged cleanly: this branch's four lines and `v2`'s new tap test. No Forge file changed, so the full edition was not rebuilt.

## What was built

- **Typefaces** (`packages/ui/fonts/`, `src/fonts.css`, `scripts/fetch-fonts.mjs`, `src/fonts.test.ts`, `docs/licensing.md`). Seven files: Plex Sans 400 and 600, Plex Sans Condensed 600, Plex Mono 400 and 600, Newsreader 400 and 400 italic. They are copied byte for byte from `@ibm/plex-sans` 2.0.0, `@ibm/plex-sans-condensed` 3.0.0, `@ibm/plex-mono` 2.5.0 and `@fontsource/newsreader` 5.3.1. Those were the registry's current versions on 2026-12-19. The script checks each tarball's published integrity and each file's digest. The tests recheck the digests and require `font-display: swap` on every face, every face served from this origin (no `local()` copy and no remote one), every vendored file used, and a face for the first family of every font token. No npm package was added for them. `.gitattributes` keeps the files and licences byte for byte. Each face falls back to the platform's own (Plex Sans to `system-ui`, Plex Sans Condensed to Arial Narrow, Plex Mono to `ui-monospace`, Newsreader to Charter and Georgia).
- **Tokens** (`packages/ui/src/tokens.css`, `token-sheet.ts`, `contrast.ts`, `index.ts`, `tailwind.css`, `tokens.test.ts`). They cover:
  - grey neutrals with ink as the one accent, in light and dark;
  - `--gc-surface-selected` for the chosen search result;
  - plate colours for the structure viewer;
  - a type scale from 11 to 44 px, three line heights and two weights;
  - spacing on a 4 px step, a 44 px target size and four radii;
  - one elevation for floating surfaces;
  - four durations under 400 ms (140, 220, 340 and 380 ms) and one easing, all 0 ms under reduced motion;
  - seven stacking layers, from map to skip link.

  Tailwind's theme (`tailwind.css`) maps every kind: faces, weights, sizes, line heights, spacing, radii, elevation, colours, easing, durations and layers, so `p-4`, `duration-fast` or `z-bar` read the tokens. `packages/ui/src/tailwind.test.ts` compiles the sheet with Tailwind and requires one utility of each kind to read its token. It sits beside the sheet, not in the app, so that the app's Tailwind build never sees the utility names it lists. For it, `packages/ui` gains `tailwindcss` 4.3.5 as a development dependency, the version the app pins and the registry's current one. Spacing steps from `--gc-space-1`, which equals Tailwind's own 0.25rem, so the few spacing utilities the app uses (`mt-1`, `p-2`, `gap-x-4` and the like) compute as before. A reader's pick of theme sets `data-theme` on the root. The dark values are written twice, for the system's dark and the picked dark, and a test requires the two copies to match.
- **The theme** (`apps/web/src/theme.ts` with tests, an inline script in `index.html`). It follows `prefers-color-scheme`. The theme button ("Dark theme", `aria-pressed`) flips it. The pick is kept in `localStorage` only while it differs from the system, so pressing back lets the system lead again. The inline script applies a kept pick before the first paint, which the test checks with the app's script blocked. Other tabs follow through the `storage` event.
- **The frame** (`frame.tsx`, `frame.css`). It holds the skip link, the header with a named `nav` (mark link home, way back to the map), the search, the theme button, and `main`. The map uses the floating variant and the other pages the slim one. Today's search moved into the bar unchanged. On the protein page, choosing a protein in the search opens it on the map. The page for an unknown address is in the frame too.
- **Shared pieces.** `icon-button.tsx` has a 44 × 44 px target and an accessible name. `tooltip.tsx` opens on hover after 350 ms, on keyboard focus, or when a finger rests for 500 ms. Escape or a touch elsewhere closes it, and the press that showed it does not operate the control. `floating-panel.tsx` is a named region with a close button. `disclosure.tsx` uses `aria-expanded`. `phone-sheet.tsx` and `phone-sheet-position.ts` (with tests) rest at a peek, half or full height. A drag snaps to the nearest one. ArrowUp and ArrowDown step, Home and End go to the ends, and a tap or Enter moves on one place. `kind-mark.tsx` shows the value kind: measured, curated, predicted or "Written by AI". `icons.tsx` holds the icons. The screens do not use the pieces yet; the map screen and protein page steps will. Today the frame uses the icon button and icons, and the development page uses all of them.
- **The development page** (`dev-pieces-page.tsx`, `dev-pieces.css`, a route in `router.tsx`). `/dev/pieces` shows every piece in both themes side by side. It is added only when `import.meta.env.DEV`, like the `?repeat` and `?measure` switches, and it loads lazily. `apps/web/scripts/check-pieces.mjs` runs 20 keyboard and touch checks against it.
- **The stylesheet split.** `frame.css` holds the frame, the search's look in the bar, the shared pieces and the loading message. `map.css` holds the map screen. `walkthrough.css` holds the walkthrough. The protein page keeps its own `protein-page-reading.css`, `protein-structure.css` and `protein-annotations.css`, with type and plate tokens in place of literal faces and colours. I compared `v2`'s `styles.css` with the three new sheets rule by rule, by selector, enclosing at-rule and declarations, using a scratch script. Of its 160 rules, 134 are unchanged and 70 rules are new (the frame and the pieces). 15 were dropped: the masthead, wordmark, brand mark, taxon and `.atlas-shell` rules, and the shared `.atlas-status, .atlas-failure` rule, which became one rule each with the same declarations. 11 changed, each for type or tokens only:
  - the search list's shadow became the elevation token;
  - the chosen result's colour-mix became `--gc-surface-selected`, which computes to the same colour;
  - the weights 500, 520, 550, 580 and 620 became 400 or 600 (`.map-heading h1`, `.rail-title`, `.note summary`, `.protein-record h2`, `.protein-fact dd`, `.notes-handle`);
  - `.group-label` became the condensed face;
  - `.trail-question` moved from Georgia to Plex Sans;
  - `.atlas-failure` gained the two declarations of the split shared rule.
- **The browser tests.** `frame.spec.ts` has 13 tests. The audits in `atlas.spec.ts` and `trail.spec.ts` now run in both themes. `protein-page.ts` walks the slim bar. `loading.spec.ts` reads the whole page, because the search sits outside `main`. In `search.spec.ts` the short-viewport test's window is 130 px instead of 160. The bar puts the search 29 px higher than the masthead did (measured on a phone, 375 × 812), so the window is cut by about the same amount to leave the list the same room.
- **Pictures.** `apps/web/scripts/capture-interface.mjs` takes the twelve pictures, or the pieces page with `--pieces`, from local servers only.

## Decisions the order left open

- **Plex comes in IBM's own subsets.** The order asks for files subset to what the app needs. Plex's licence reserves the name "Plex", and under the OFL a subset is a modified version, so a subset cut here would have to be renamed. I serve IBM's published Latin-1 subsets unchanged instead, at about 21 KB a face. Newsreader reserves no name; it comes as Fontsource's Latin subset.
- **Which face does what.** I followed decision 18: Newsreader only for the protein page's title and UniProt's prose. The protein page's section headings and the walkthrough's question were in Georgia, and they move to Plex Sans, because plan section 3.6 keeps the serif for prose. The `x` and `y` of the map coordinates stay in serif italic, now Newsreader's, because they are variables. The saved offline walkthrough (`offline-walkthrough.css`) keeps Georgia and system faces. It is a single file a reader keeps, and putting about 80 KB of type into it is a decision for its owner.
- **Two weights.** Each face has two weights, 400 and 600. Every weight between them in the old sheets moved to the nearer one.
- **Neutrals.** Decision 18 and plan section 3.6 ask for neutral surfaces and one accent. The old palette had a warm, greenish off-white and a green accent. The new neutrals have no hue, and the accent is ink (`#14181b` in light, `#e8ecee` in dark). The role colours did not change and keep 3:1 against the new map surface in both themes, so the palette search was not needed.
- **The theme button.** It is one toggle with `aria-pressed`, the same in every frame. A press always gives the other theme. A pick that matches the system is not stored, so a reader who returns to the system's theme follows the system again. `atlas-view.tsx` belongs to the engine step and reads the map's colours only when the system's theme changes. To recolour the map on a press without touching it, `atlas-page.tsx` remounts the view, keyed by the number of presses. The cost: a press redraws the map from where a fresh map starts, or from the focused protein if there is one, so the reader's pan and zoom are lost. The map screen step should have `atlas-view.tsx` subscribe to `useTheme()` and drop the key.
- **The bar sits above the map, not over it.** The order leaves the map page's layout to the map screen step. So the bar has the floating look but stays in the page's flow, and the map below it is laid out as before.
- **"Homo sapiens" left the masthead.** The bar has room for the mark, the search and the theme only. The species is in the page's title and in the bar's accessible name: "GenomeCanvas, the human proteome map".
- **The value-kind marker.** It reuses the shapes the map's caption and the walkthrough already use for curated (a square on a heavy base) and predicted (a dashed ring). Measured is a filled square and generated a half-filled ring. The words are "Measured", "Curated", "Predicted" and "Written by AI". A reader may not know what "generated" means here, and plan section 4.10 says such values are "marked as AI-written". The shape and the word say the kind, never colour alone.
- **The tooltip on touch.** A touch has no hover, so a finger held 500 ms shows the tip. The tip stays after the finger lifts, so it can be read, and that press does not also operate the control. A tap still operates the control at once.
- **The development page's switch** is `import.meta.env.DEV`, the switch `dev-switches.ts` already uses. A test and a search of the build show the page is absent from production.

## What was learned

- **Playwright's screenshots wait for web fonts.** A test that looks at text while fonts are still loading cannot use `locator.screenshot()`; it times out "waiting for fonts to load". Chromium's `Page.captureScreenshot` over CDP looks at once.
- **Page text over a WebGL canvas is part of a canvas screenshot.** A translucent label over a dot can be composited one step differently after the context comes back. A pixel-exact test of the GPU's drawing should hide page text over the canvas.
- **A drag sends no click.** Any flag set by a drag to swallow the next click must be cleared on the next press too, or the next real tap is lost. Only the touch check found this. Mouse tests did not.
- **A capture-phase `stopPropagation()` in React stops the native event at the root**, so the control's own click handlers never run. That is how the press that showed a tooltip is kept from operating the control.
- **The map measures its labels in the wrong face.** `atlas-view.tsx`'s `LABEL_FONT` is still `600 12px system-ui`, while the labels are drawn in Plex Sans Condensed, which is narrower. Labels are placed as if wider than they are, and before the condensed face loads, labels may be measured and drawn in different faces. The map screen step should set `LABEL_FONT` to the condensed face and measure after `document.fonts.ready`.
- **The protein page's type is over 100 KB** (126,272 bytes). Ways to trim it: Plex Mono 600 (17,872) could go if the identifiers used 400; Newsreader italic (24,340) is used only for `x` and `y`, which could be Plex Mono or an upright face. Either brings the page under 100 KB.
- **Tailwind 4 ignores a theme namespace it does not know.** `--duration-*` in `@theme` raised no error and made no utility; Tailwind reads durations from `--transition-duration-*` and layers from `--z-index-*`. Only compiling a utility shows the difference, which is what the new test does.
- **Tailwind's build reads the app's tests too.** It looks for class names in every file under `apps/web`, so a utility named in a test ships in the production stylesheet. The Tailwind test did that at `c3af92c`, until `69b217f` moved it. An older case remains: two tests name an edition `pr-45`, so the stylesheet carries `.pr-45{padding-right:calc(var(--gc-space-1) * 45)}`.
- **A change to the main stylesheet renames scripts.** Vite counts a chunk's stylesheet names in its hash, so the entry and every chunk that imports from it get new names. The first-load figure can then move by a few bytes with no script changed, as it did here from 119.4 to 119.3 KB.
- **The early theme script is inline.** The app sets no content security policy today. If one is added, the script needs a hash in it.

## Ideas outside this order

- The map screen step: subscribe `atlas-view.tsx` to the theme store and drop the remount; set `LABEL_FONT` to the condensed face; float the bar over the map; give the phone search a placeholder that fits 375 px.
- The protein page step: trim the page's type as above. On a phone, the search could fold into an icon so the slim bar is one row again.
- Every screen: the pieces are ready to replace the screens' hand-made tooltips, panels and disclosures. The value-kind marker could replace `.evidence-tag`.
- The app's stylesheet: Tailwind 4.3.5 reads `@source not "<glob>"`, so `frame.css` could keep the app's test files out of the scan. That would drop the stray `.pr-45` and stop the next test from adding to the stylesheet.

## For the lead to verify

- **The engine test.** `908dd69` changes `apps/web/e2e/map-engine.spec.ts`, which belongs to the engine step: it hides region labels during the context-loss comparison. The evidence is under "Merging `v2`".
- **Pictures.** Look at `docs/build/visuals/interface-foundation/README.md` and its pairs, especially p53's page on a phone, where the content now starts about 50 px lower.
- **Linux.** All browser tests ran on macOS with SwiftShader. The type-byte tests and the fallback test do not depend on the GPU, but the context-loss test's 20 of 20 is macOS only.
- **The saved offline walkthrough** keeps Georgia. Decide whether it should carry the new type.
- **A development dependency.** `packages/ui` now lists `tailwindcss` 4.3.5, the app's own pin, so its test can compile the sheet. `pnpm-lock.yaml` gains three lines.
