STATUS: DONE
Exit criteria: 3 of 3 passed.

# Search with a short viewport or an input method

A selected result taller than the popup now scrolls to its start, keeping its symbol and accession visible. Rows that fit still scroll only far enough to remain fully visible. Composing input events stay with the input method. Regular Enter still opens the selected result.

Two new Playwright regressions ran against the sample Worker preview with one Chromium worker on an isolated loopback port.

| Regression | Before the fixes | After the fixes |
|---|---|---|
| Enter during composition | Open record changed from `Q8WZ42` to `P04637` | Open record, active result and query stayed in place. A regular Enter then opened `P04637`. |
| Active identity in a 160 px visual viewport | The row was taller than the popup and its identity was outside the visible area | The same row remained taller than the popup and its identity fit completely within the visible area. |

The baseline run reported two failures at those assertions. The patched run reported seven passes in 5.6 s. It covered both new cases, the existing desktop hover, arrow and Escape checks in each theme, the ordinary phone viewport, 225 px visual viewport and touch check in each theme, and the existing keyboard scrolling case. The composition event and visual viewport shrink were simulated in Chromium.

The two changed files passed Biome. The web TypeScript check, Vite build and staged diff check passed. The lead owns the combined checks and visual review.
