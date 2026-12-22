# Names on their own proteins, and search by everyday names

Captures of the full edition served by `vite preview` from local storage, with
`apps/web/scripts/capture-whole-map.mjs`. "Before" is the previous reviewed full
edition (manifest `c0f0aaaa…`, `groups/1`), where a name stood on the mean of its
group. "After" is the edition of this step (`90504dda…`, `groups/2`, commit
`71e5ede`), where it stands on one of the group's own proteins. No protein moved.
Which names fit on the screen is decided by the app's label rules, which this
step did not change; other names fit now because the names stand elsewhere.

## The whole map

| View | Before | After |
|---|---|---|
| 1440 × 900, light | [Before](map-before-desktop-light.webp) | [After](map-after-desktop-light.webp) |
| 1440 × 900, dark | [Before](map-before-desktop-dark.webp) | [After](map-after-desktop-dark.webp) |
| 375 × 812, light | [Before](map-before-phone-light.webp) | [After](map-after-phone-light.webp) |
| 375 × 812, dark | [Before](map-before-phone-dark.webp) | [After](map-after-phone-dark.webp) |

Names a reader sees, the same in both themes. Their positions on the screen are in
[`names-before.json`](names-before.json) and [`names-after.json`](names-after.json).

- 1440 × 900 before (15): DNA-binding transcription factor activity;
  S-adenosyl-L-methionine; Krueppel C2H2-type zinc-finger protein family;
  EGF-like domain; Olfaction; TPR repeat; Endoplasmic reticulum membrane;
  RNA-binding; Ribonucleoprotein; T cell receptor; Keratin; ANK repeat;
  TRIM/RBCC family; Actin family; Tetraspanin family.
- 1440 × 900 after (17): DNA-binding transcription factor activity;
  S-adenosyl-L-methionine; Krueppel C2H2-type zinc-finger protein family;
  EGF-like domain; Mitochondrial matrix; Olfaction; Helicase; WD repeat; Golgi
  apparatus; Protein kinase superfamily; Ion channel; Transport; Calcium ion
  binding; Secreted; T cell receptor; Keratin; USP17 subfamily.
- 375 × 812 before (5): S-adenosyl-L-methionine; EGF-like domain; Olfaction;
  Nucleolus; Keratin.
- 375 × 812 after (6): S-adenosyl-L-methionine; EGF-like domain; Cilium;
  Olfaction; Nucleolus; Actin family.

A name's backing hides the dots under it. Now that a name stands on its own
proteins, those are some of the dots it names, as at Olfaction and T cell
receptor on the whole map. Zooming in uncovers them.

## Search by another name

| Typed | 1440 × 900 | 375 × 812 |
|---|---|---|
| HER2 | [Light](search-her2-desktop-light.webp), [dark](search-her2-desktop-dark.webp) | [Light](search-her2-phone-light.webp), [dark](search-her2-phone-dark.webp) |
| PSA, a name three proteins carry | [Light](search-psa-desktop-light.webp), [dark](search-psa-desktop-dark.webp) | [Light](search-psa-phone-light.webp), [dark](search-psa-phone-dark.webp) |
