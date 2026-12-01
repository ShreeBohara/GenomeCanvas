# Work order · Check the walkthrough away from the atlas

Read PROJECT.md, AGENTS.md, the reader-session guide and the offline-walkthrough order. Work in a separate v2 clone. Own one focused Playwright spec and your report. Do not change the app. Check the public download through a normal browser with real release files. Coordinate test selectors and integrated commits with the lead and builder.

1. Load a normal verified step, save the file, close the atlas page and reopen the file separately with scripts off and networking disabled. Inspect both proteins, native navigation, evidence disclosure and optional online citations. Ensure no local installation paths or server URLs are required. Check content against independent values from the release, including edition and source hashes.
2. Test sample and full with appropriate project selection and keep the check bounded. Verify deterministic output from either step if practical and include a check for incorrect or unavailable evidence. Inspect the result on a small screen and desktop in both themes. Report actual outcomes and any limitations.
3. Make the test fail on the missing feature before verifying it passes on the integrated implementation. Surface problems immediately. Write docs/build/reports/offline-walkthrough-review.md. Do not push, start simultaneous heavy suites, revise the guide, or contact readers.
