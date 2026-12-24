STATUS: DONE
3 of 3 exit criteria passed.

The original 375 × 812 Chromium check returned **1 failed** with an evidence request set to HTTP 503 and the graphics module blocked. Its accessibility snapshot showed two buttons named “Try again.” The graphics failure incorrectly said the map data had not arrived.

The walkthrough now keeps **Retry evidence** beside its evidence warning. That action retries the release records on the current step. A failed graphics download has its own message and **Reload page** action. Missing or damaged atlas data retains the page reload, and unsupported WebGL retains its existing explanation.

Against the rebuilt local production preview, the targeted `e2e/loading.spec.ts` run with one Playwright worker returned **4 passed (4.2s)**. The combined failure withheld the titin claim. Once the evidence response recovered, the test used **Retry evidence** and observed the release explanation and enabled search at the same URL and document time origin, with graphics still unavailable. After restoring the graphics response, **Reload page** changed the time origin and drew the map. The three adjacent checks passed for an ordinary evidence retry, a damaged details file and truncated map data.

`corepack pnpm --filter @genomecanvas/web run typecheck` passed. The targeted message Vitest run returned **2 passed**, and Biome checked the five edited code and test files.
