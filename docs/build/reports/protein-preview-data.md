STATUS: DONE
3 of 3 exit criteria passed.

1. The preview returns the verified accession, display name, sample flag, UniProt version and manifest SHA-256. Missing recommended names use the browser’s gene-symbol and accession fallbacks. Invalid links return 400. A missing protein or unretained pin returns 404. Missing source attribution, damaged evidence and unreadable storage return 503. These responses contain only the status fields.
2. The lookup uses the browser’s literal pin parser, edition-folder rules, manifest verification and protein-index validation. A current request read the alias, the manifest at its digest and the protein index. A retained request read the archived manifest and index. Tests also opened a preview folder, the full sibling edition and a mirror holding a matching older alias. Each storage binding retains at most one completed name index. A delayed, damaged read returned 503 while a simultaneous request read and verified its own copy.
3. `corepack pnpm --filter @genomecanvas/web exec vitest run worker/protein-preview-data.test.ts src/protein-record.test.ts` passed 14 tests, including eight new preview tests. Removing the digest comparison from the cache lookup made the update test fail with “First record” where it expected “Revised record”. Restoring the comparison returned the suite to green. `corepack pnpm check` passed lint, formatting, type checking, 410 unit tests, builds and the first-load budget of 115.1 KB gzip against 150 KB.

Local v2 commits: `4ef6397` and `8a4b889`. The lead owns the integrated browser, visual and release checks.
