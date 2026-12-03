STATUS: DONE
Exit criteria: 4 of 4 passed in the isolated page checkout.

1. The protein record and its evidence links paint while the structure index is held back. The reader verifies the selected block and requests only the byte range for the selected model. The browser test observed one 5,502-byte range for p53 from the sample’s 10,679,914-byte pack. It observed a second range only after selecting another titin fragment. Navigating to another protein aborted a pending read. An ignored Range header cancelled the response body without consuming it or retrying.
2. The page draws a lit tube through the source alpha-carbon positions. Keyboard, pointer and touch commands rotate the projection; zoom and reset use the same typed reducer. Fragment selection resets the orientation. Chromium tests compared actual drawing pixels before and after rotation, zoom and reset. Four p53 captures at 1440 × 900 and 375 × 812 covered light and dark themes and passed axe. The first phone capture exposed seams between residues; depth buffering and edge blending removed them.
3. The model cites AlphaFold DB and its edition, explains the confidence colours, and gives the source residue range, mean pLDDT, confidence counts and secondary-structure counts. Titin’s fragments are separate predictions. An older-sequence note appears above the affected drawing. Chromium checked the recorded absence, a damaged response, a pre-structure edition, an altered sequence qualification and reading with canvas unavailable.
4. The 24 reader integrity tests passed. Changing the confidence boundary to count exactly 90 as very high made the shared-vector test fail; restoring it returned the suite to green. The local sample browser run passed 21 checks in 22.1 seconds, including nine existing protein-page tests, eight structure tests and four visual accessibility checks. Lint, format and workspace type checks passed. First-load JavaScript measured 115.4 KB gzip against the 150 KB limit. The separate structure chunk measured 6.1 KB gzip.

The full-edition build, independent integration checks, visual evidence for the owner and CI belong to the lead’s work order.

## Linux touch-test follow-up

The failed Linux run had a fully painted 339 × 224 canvas. Its post-tap image matched the independently captured rotated pose on 75,885 of 75,936 pixels across platforms, with identical nontransparent bounds. The browser trace showed that the gesture began with part of Reset below the viewport. Playwright scrolled immediately before tapping. The test now brings the drawing and its controls fully into view before the drag, then checks that the entire native Reset button is visible. Both pixel comparisons still run against the actual canvas.

The focused Chromium test passed five repetitions. A separate local probe placed Reset at the viewport edge and recorded native touch events. It passed five more repetitions after bringing the full plate into view. The Linux CI rerun belongs to the lead.

## Native touch activation on Linux

Bringing the whole plate into view did not resolve the failure in CI. A local reproduction used the pinned Playwright 1.65.1 image for Linux amd64 with Chromium 159.0.8154.6. The fast drag rotated p53. Reset then received pointerdown, touchstart, pointerup and touchend at the correct button, but Chromium withheld its click. This also happened with mobile emulation enabled. Observing a slower drag produced a normal click, as did explicitly consuming the fast touch movement.

The drawing surface now cancels the browser’s default touchmove during an active pointer drag. The pointer handler still rotates the model. The buttons continue to use their native click and keyboard behaviour. The phone test uses mobile viewport emulation and still checks exact before, rotated and reset pixels. A second test compares one zoom tap to one keyboard zoom and checks that sweeping off the zoom button leaves the model alone.

Against the previous component the updated Linux phone test failed its final pixel equality check. Against the corrected local build both targeted tests passed five repetitions, 10 checks in 36.6 seconds. Web type checking, targeted lint and formatting passed.
