STATUS: DONE
4 of 4 work-order criteria passed in targeted checks.

## Release binding

The reader hashes the manifest bytes it parses, then checks the requested pin before resolving a step. The existing loader checks the release files against their hashes. The walkthrough checks the accession, name, gene, source and placement. Titin also requires the matching unplaced row, reason code, release sentence and sequence length above the recorded cutoff.

I ran the production loader and resolver against both existing releases. The sample manifest SHA-256 was `b52f02eab45187de26627f9f6903c92f405dad59da478a2cae387bc888a8e0ac`, the full manifest SHA-256 was `0db0aa8867bda9d30f7e803de4d74df51a9b8246fa2a8431ebd949cf892dabae`. All four resolutions returned ready. P04637 had 393 amino acids and finite coordinates at zero-based rows 66 and 3,433 respectively. Q8WZ42 had 34,350 amino acids, two missing coordinates and the length-related explanation at rows 169 and 14,425. Both cited UniProt 2026_04.

## Reading and replay

Choose **Follow p53 and titin**, then **Next**. Each step identifies the curated sequence and predicted position. **Evidence and sources** gives the release row, the current UniProt entry and the files from the pinned release. **Open step link** works independently of clipboard access. **Return to atlas** restores the entry, and selecting a protein leaves the walkthrough.

The independent reviewer reported 18 passing sample browser cases at the source-label revision, including keyboard navigation, unavailable WebGL, sharing, refusals and two accessibility audits. In my final full-release phone checks at 375 × 812, the overview map was 523 pixels high. Both navigation buttons were visible on both steps in both themes. The p53 pin was inside the canvas.

A first replay from p53 left titin looking at the previous neighbourhood. After the fix, Next and a fresh titin link restored identical full-release cameras at each viewport. Both centred at approximately (−0.438, −6.209), with zoom 2.939 at 1440 × 900 and 0.206 at 375 × 812. Ordinary unplaced selection retains the reader's camera.

## Checks and limits

- Focused Vitest runs passed all 17 walkthrough tests and all 22 release-reader tests, one worker each. Replacing the displayed sequence length with 393 made the component test fail on an expected 555. Restoring the release field returned it to green.
- A one-worker Playwright regression read the WebGL framebuffer immediately after a bitmap resize. It found zero visible pixels on the pre-fix build and passed on the fixed full-release preview. Resizing and drawing now happen in the same frame.
- The web TypeScript checks passed. The lead owns integrated checks and final visual verification. A shared step requires access to the same reviewed release. Reader comprehension still needs to be tested with people.
