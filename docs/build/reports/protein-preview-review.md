STATUS: DONE
3 of 3 exit criteria passed.

## First response and edition evidence

The regression specs read the Forge manifest, protein index and unplaced rows from disk and independently check the file hashes. Both manifests reported UniProt `2026_04`. The sample tests used `P38398` (Breast cancer type 1 susceptibility protein) and the unplaced `P01858` (Phagocytosis-stimulating peptide). The full tests used `A0A1B0GTH6` (Casein kinase II subunit alpha'-interacting protein) and the unplaced `A0A3G1DIU6` (Small humanin-like peptide 2).

With JavaScript disabled and `Twitterbot/1.0`, Chromium verified that the initial response supplied one title and one of each required description and social tag. The Open Graph and Twitter titles included the name and sample or full atlas, and their descriptions cited the UniProt version. The canonical link and Open Graph URL matched the requested local record address, including the entire edition query where present. Both image tags pointed to the same local PNG, which returned HTTP 200, an image content type and the PNG signature. The shared checks covered HTTP 400 for invalid addresses, HTTP 404 for unknown records and unavailable pins, and the generic shell in both cases. A `bytes=0-1535` request returned the exact requested prefix with HTTP 206, and HEAD returned HTTP 200 with an empty body. The interactive browser opened the same pinned record and rendered the curated sequence length.

In the full build, a sample path paired with the full manifest hash returned HTTP 404. The same full build opened BRCA1's bare address as full and its explicit sample pin as sample. The positive cross-edition case runs when both editions are published in the local R2 store. It ran in this review with both editions available.

## Before and after

- Built the old code at `c8c11bc` with `corepack pnpm --filter @genomecanvas/web run build`. The focused Playwright check at port 4196 printed `1 failed`. It expected `Breast cancer type 1 susceptibility protein` and received `Human proteome · GenomeCanvas`.
- Built the combined sample code and ran the new sample spec through `corepack pnpm --filter @genomecanvas/web exec playwright test` using a temporary config for port 4196. It printed `5 passed (6.2s)`.
- Built the full variant with `VITE_RELEASE_BASE_URL=/release/atlas-full/` and ran the new full spec on the same port with both local editions available. It printed `7 passed (11.8s)`, including both cross-edition cases.
- The web type check exited 0. Biome lint and format each checked all 3 spec files with no changes. `git diff --check` exited 0.

## Handoff

The test commits are `c678d78` and `6551517` on local `v2`. The tests live in the normal sample and full suites. This review ran the focused specs in a separate clone and used existing local release bytes. The lead owns the complete checks, visual inspection and push.
