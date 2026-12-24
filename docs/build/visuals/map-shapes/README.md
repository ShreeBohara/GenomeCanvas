# Comparing p53 and its neighbours

The recording opens the full proteome as points, searches for p53, compares its predicted backbone with nearby proteins, then selects RELA from its outline. The camera moves closer in three zoom steps. The same magenta colour denotes the broad role assigned to these proteins throughout. [Watch the 16-second recording](explore-p53-and-rela.mp4)

| Full atlas | Compare shapes | Three more zoom steps |
|---|---|---|
| Desktop, light, 1440 × 900 | [Comparison](full-1440-light-comparison.webp) | [Closer](full-1440-light-closer.webp) |
| Desktop, dark, 1440 × 900 | [Comparison](full-1440-dark-comparison.webp) | [Closer](full-1440-dark-closer.webp) |
| Phone, light, 375 × 812 | [Comparison](full-375-light-comparison.webp) | [Closer](full-375-light-closer.webp) |
| Phone, dark, 375 × 812 | [Comparison](full-375-dark-comparison.webp) | [Closer](full-375-dark-closer.webp) |

The label marks p53. RELA sits above and to its right, and RELB sits almost directly to its right. At 380 CSS pixels per map unit, these three proteins have room for 32-pixel outlines. At 742.1875 pixels per unit, all three grow to 64 pixels. Their relative map positions stay fixed. Each shape is a flat projection of a separately scaled prediction. Crossings obscure parts of the chain, and the outlines do not show relative molecular size.

These lossless images and the recording show the running full edition `37c17c619491dac001728619889f9a89d8e855bd8a153bee688b99a60095705a` at device pixel ratio one. On the phone the p53 label moves to the open side and all three outlines clear the controls. The desktop comparison includes another protein partly visible at the map's right edge. [Renderer checks](../../reports/map-shape-view.md) · [Earlier prototype study](../../reports/map-shape-spike.md)
