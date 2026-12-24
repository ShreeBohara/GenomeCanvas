STATUS: DONE
3 of 3 exit criteria passed.

## Offline evidence

From either verified step, Enter on **Save walkthrough for offline reading** downloaded the same filename and bytes for that edition. The names included the full manifest digest. Sample copies were 5,022 bytes and full copies were 5,024 bytes.

I closed the atlas tab and opened the saved file in a fresh Chromium context with JavaScript and networking disabled. Enter followed the native p53, titin and Evidence and sources links. The browser recorded zero HTTP requests. The two optional links were marked online and pointed to the corresponding current UniProt entries.

The regression calculates the SHA-256 of the built manifest and each of the three cited source files and decodes map coordinates directly from the binary. Both editions showed p53's 393 amino acids and rounded predicted coordinates of x −48.676 and y 47.948, and titin's 34,350 amino acids and exact quoted absence reason. The sample rows were 66 and 169, and the full rows were 3,433 and 14,425. Both copies identified the excerpts, UniProt release 2026_04, curated sequences and the exact atlas file digests.

## Appearance and printing

I inspected the downloaded sample at 375 × 812 and 1440 × 900 in light and dark. Both viewport widths matched the document widths. The long hashes wrapped within the phone column, and the headings, quotation and link styling remained legible in both themes. Chromium's A4 print produced two pages. Both proteins appeared on the first page, and the second kept the evidence heading with the source credit and hashes.

## Regression and failure checks

In the disposable local preview, the real release uploader printed `7 written, 0 already there, none deleted` for the sample and `9 written, 0 already there, none deleted` for the full profile. The new sample test on baseline `e43112d` found the verified p53 heading and then failed at the missing save link. Playwright reported `1 failed`.

With the implementation and print follow-up, the focused Chromium sample command returned `2 passed (14.8s)` and the full command returned `2 passed (11.8s)`. For each profile, an HTTP 503 on the unplaced evidence request showed the existing release-evidence warning and withheld the save link. Web typecheck exited zero. Biome checked all three spec files with no fixes.

The two existing Playwright configurations automatically register the relevant profile's tests. The isolated runs used equivalent configs on a separate local port and one worker. The full case uses the ordinary full-default build. Online citation checks covered URLs and labels in the offline copy.
