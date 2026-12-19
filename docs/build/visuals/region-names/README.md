# Region names on the full map

Captures of the full edition served by `vite preview` from local storage, with
`apps/web/scripts/capture-region-names.mjs`. "Before" is the previous reviewed
full edition (manifest `73feecd1…`, `groups/0`), served as the current edition
at the same camera; "after" is the edition this step built at commit `645f9f6`
(`4cbb0fcd…`, `groups/1`). Only the groups file and the manifest differ between
the two. The final edition (`c0f0aaaa…`) differs from "after" only in the reason
given for one rewording in the groups file's rule block, which no picture shows.
The names are placed by the app's existing label rules, largest group first,
which this step did not change.

## The map, light theme

| View | Before | After |
|---|---|---|
| Whole map, 1440 × 900 | [Before](map-before-desktop.webp) | [After](map-after-desktop.webp) |
| Whole map, 375 × 812 | [Before](map-before-phone.webp) | [After](map-after-phone.webp) |
| Focused on MYOD1, 1440 × 900 | [Before](focus-before-desktop.webp) | [After](focus-after-desktop.webp) |
| Focused on MYOD1, 375 × 812 | Identical to after | [After](focus-after-phone.webp) |

Names a reader sees on the whole map:

- 1440 × 900 before (14): DNA-binding transcription factor activity, RNA
  polymerase II-specific; S-adenosyl-L-methionine; krueppel C2H2-type
  zinc-finger protein family; Signal; Hydrolase; Coiled coil; Olfaction;
  Transmembrane helix; Transport; RNA-binding; Ribonucleoprotein;
  mitochondrion; T cell receptor; Keratin.
- 1440 × 900 after (13): DNA-binding transcription factor activity;
  S-adenosyl-L-methionine; Krueppel C2H2-type zinc-finger protein family;
  EGF-like domain; Olfaction; TPR repeat; Endoplasmic reticulum membrane;
  RNA-binding; Ribonucleoprotein; T cell receptor; Keratin; ANK repeat;
  Adaptive immunity.
- 375 × 812 before (7): S-adenosyl-L-methionine; Signal; Olfaction; RNA
  binding; Transport; Keratin; Tumor antigen.
- 375 × 812 after (5): S-adenosyl-L-methionine; EGF-like domain; Olfaction;
  Nucleolus; Keratin.
- Focused on MYOD1 at 1440 × 900, before: Transcription regulation (twice, two
  groups), Zinc-finger, nuclear hormone receptor family, intermediate filament
  family. After: Transcription, Transcription regulation, Zinc-finger, Nuclear
  hormone receptor family, Intermediate filament family.

## A coarser level: tried and not added

[Desktop](regions-candidate-desktop.webp) · [Phone](regions-candidate-phone.webp)

The 135 groups were merged into 12 regions by Ward's criterion on the groups'
centres, weighted by size, and each region was named by the same rule over its
members. The names are drawn at the regions' centres over the real map, without
the app's collision rules, so they overlap on the phone; the decision rests on
what they say:

- Three of the twelve regions, 7,166 proteins (35% of the map), get no name:
  what their members share is broad (nucleoplasm, Coiled coil) or nothing
  passes the test.
- The named regions mix unrelated groups, and several names are carried by
  about a quarter of the members: Transferase (24%), Cytoskeleton (24%),
  Mitochondrion (25%). The Krueppel region also holds the keratin and
  intermediate filament groups; the Transferase region holds ion channels,
  the mitochondrial matrix and cytochrome P450s.
- With 8 regions, 3 (9,125 proteins) are unnamed; with 16, 3 (6,161 proteins)
  are unnamed and 8 of the 13 names are carried by fewer than 30% of members.

The group names already shown on the whole map are more specific than any of
these, so the map keeps one level of names.

## The text that shows a name with its evidence

| View | Light | Dark |
|---|---|---|
| Protein panel, 1440 × 900 | [Light](text-protein-desktop-light.webp) | [Dark](text-protein-desktop-dark.webp) |
| Protein panel, 375 × 812 | [Light](text-protein-phone-light.webp) | [Dark](text-protein-phone-dark.webp) |
| Groups table, first rows, 1440 × 900 | [Light](text-groups-desktop-light.webp) | [Dark](text-groups-desktop-dark.webp) |
| Groups table, first rows, 375 × 812 | [Light](text-groups-phone-light.webp) | [Dark](text-groups-phone-dark.webp) |
| Groups table, passed-over annotations, 1440 × 900 | [Light](text-groups-passed-over-desktop-light.webp) | [Dark](text-groups-passed-over-desktop-dark.webp) |
| Groups table, passed-over annotations, 375 × 812 | [Light](text-groups-passed-over-phone-light.webp) | [Dark](text-groups-passed-over-phone-dark.webp) |

The protein panel shows MYOD1, whose group's name is reworded: the panel names
the vocabulary's own term beside it. The first row of the groups table shows
the same name with "Shortened from" and the term; the passed-over view shows the
EGF-like domain group, whose two most significant annotations, Signal and
Disulfide bond, are marked too broad to name a group.
