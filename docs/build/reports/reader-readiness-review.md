STATUS: DONE
Exit criteria: 3 of 3 passed (next milestone, reproducible check, reader-session handoff).

# Reader readiness after the first Trail

Reviewed `v2` at `bb84378`, the first-Trail work order, and the existing sample and full release files. The Trail was under development during this review.

## Next milestone: let readers check the answer and find the proteins again

Keep the first session on the pinned sample. Put the UniProt record and the release evidence next to the sentence each supports. The current inspector links to the live protein entry, which helps a reader identify the protein and check the canonical sequence. The entry alone cannot show why its dot is missing. For titin, let the reader inspect the release’s missing-position reason and identify the pinned UniProt ProtT5 input and its length rule. For p53, show the confirmed placement and explain what the predicted position means. Label the live entry and the pinned evidence distinctly. The [map-method verification](phase-2d.md) records how the source rule and FASTA were checked against the embedding file. A shortened explanation should keep the scope to this embedding set and this map.

The highest-priority confirmed interaction defect affects a reader returning from the Trail to look up its subject. Searching for `p53` in the full atlas ranks **O14683 / TP53I11** first and **P04637 / TP53** second. The [search input](../../../apps/web/src/find.tsx) preselects the first result, so typing the name from the Trail and pressing Enter selects the inducible protein. The sample gets this right and its [search test](../../../packages/query/src/search.test.ts) lacks the competing row. The pinned UniProt XML explicitly records `P53` as a synonym for `TP53`. Use that verified accession-bound alias for an exact match after an exact accession or primary gene symbol and before partial names. Keep the change scoped to the verified alias and only offer mappings whose target exists in the active release. Leave the general synonym index until it can ship with source and release data. A fixture with the actual O14683 name should fail before the change. Add a full-release browser check that typing `p53` and pressing Enter focuses P04637. Keep exact accession, `TP53` and `titin` in the check.

## Cold load

The [full-release trace](../STATUS.md#atlas-reading-milestone-2026-11-30) recorded 6.24 s to map paint and 23.50 s to searchable names under simulated slow 4G with the uncompressed local Worker. The current route waits for map paint before asking for names, then waits for proteins, groups and unplaced together before validating focus. Existing sample details weigh 57,633 bytes raw. Full details weigh 3,408,722 bytes raw, of which 3,248,445 are the protein index (549,227 bytes gzipped in the local byte check). This size comparison cannot establish hosted behaviour.

After integration, open the pinned sample step URL in a fresh throttled browser context and measure navigation to the first validated claim with a working evidence control. Repeat from the same URL with WebGL disabled and inject a failed or wrong release so a reader sees a clear failure and no unsupported claim. Use the plan’s five-second cold-replay target as a local readiness benchmark for the validated reading surface, and record map paint and names separately. If the sample passes, leave full transfer optimisation for the full release. If a full Trail still stalls, start by measuring actual response encoding and time to the claim. If transport improvements are insufficient, consider a digest-checked small evidence path for the pinned steps without weakening the existing map validation.

## Reader-session handoff

Use the same pinned build throughout the sessions. Give the participant a direct titin-step link and ask them to explain, in their own words, why titin has no dot while p53 does, then show what evidence they used. Ask them to open p53 independently from the atlas. Observe the first click, source they choose, interpretation, wait or failure, and any moderator rescue before helping. Record device, build digest and whether a share link came back to the same step. End by asking about a real situation in which they would use it and recording separately any reuse they initiate without prompting. The goal is to hear that the map needs embeddings and that titin is still in the atlas records. Participants can show either the inline release evidence or the relevant primary source without reciting numbers.

The owner arranges the early five conversations, including at least two biology teachers. A local walkthrough and a second paper example can support that formative round without publishing. The separate [Phase 5 demand test](../../../Documents/genomecanvas-2.0-plan.md#phase-5--trails-and-stories-soft-launch) still needs ten outsiders, at least three teachers, and a recorded stop-rule decision if nobody creates or reuses a walkthrough unprompted. A technically reproducible link and a correct explanation establish different things. No sessions took place in this review.

## Work that can proceed locally

Before promising long-lived public links, test that a digest-pinned link survives the next release. The [upload plan](../../../apps/web/scripts/release-upload/plan.ts) replaces `manifest.json` under the profile name. Comparing digest on a loaded profile prevents a wrong replay. It does not fetch the old manifest after an update. Prototype retaining and resolving exact manifests by digest locally with the existing hashed data files, then prove that an A link and a B link each restore their own evidence after B becomes the default. A single preserved build suffices for the early sessions. The read-only evidence and search checks can proceed now. Biologist review, a hosted staging trial, and dataset publication still depend on the owner as listed in [PROJECT.md](../../../PROJECT.md#9-what-the-owner-has-allowed-and-what-waits-on-the-owner). Structures, relationship data and the higher phases can wait until a reader identifies a question those additions would answer.

## Checks run

- Ran Node against the actual search module and both built indexes. `p53` returned 2 sample results starting with P04637 and 18 full results starting O14683, P04637. In both profiles `TP53` and `P04637` started with P04637, and `titin`, `TTN` and `Q8WZ42` started with Q8WZ42.
- Used Node SHA-256, gzip and an independent points decode. Every listed file hash matched for both releases. P04637 had the same finite position in both profiles. Q8WZ42 had NaN in both coordinates and matched `longer_than_12000` in each unplaced record.
- Read the committed sample XML, FASTA and HDF5 snapshots with Python. The XML lengths were 393 and 34,350 residues. The FASTA included both accessions. The HDF5 included a 1,024-value float16 vector for P04637 and no key for Q8WZ42.
- No app builds, browser runs, surveys or remote actions. Browser timings above come from the linked ledger.
