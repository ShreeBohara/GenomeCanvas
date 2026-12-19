# Three directions for the interface, and the choice

On 2026-12-19 three designers each prototyped one direction for Phase 4. Each prototype is a single page that draws all 20,324 placed proteins of the full release, with the release's role colours and counts. Region names, unnamed proteins and the structure viewer are placeholders in all three, and each page says so on screen. [Decision 18](../../../adr/0018-an-instrument-with-a-loupe.md) records the choice. The pictures of the interface before the redesign are in [interface-before](../interface-before/README.md).

Each designer measured the map's share of the screen: the window minus the panels that cover it.

| Direction | Desktop, whole map | Desktop, p53 selected | Phone, whole map | Phone, p53 selected | Narrowest measured state |
|---|---|---|---|---|---|
| The instrument | 88.3% | 80.8% | 84.7% | 82.2% | 80.2% (834 × 1112 tablet, selected) |
| The atlas | 88.0% | 83.4% | 92.9% | 81.8% | 81.8% |
| The specimen loupe | 87.6% | 80.5% | not reported separately | not reported separately | 80.5% (eight sizes, 360 to 2,560 px) |

## The instrument: chosen as the base

The proteome fills the window, and a few small, exact controls float over it. A reticle snaps to the protein a click will select. The key's counts follow the view. When the floating panels would cover more than a fifth of the window, they drop detail in a fixed order.

| View | Picture |
|---|---|
| Whole map, light and dark | [Light](instrument-desktop-map-light.webp) · [Dark](instrument-desktop-map-dark.webp) |
| p53 selected | [Desktop](instrument-desktop-selected-light.webp) · [Phone, light](instrument-phone-selected-light.webp) · [Phone, dark](instrument-phone-selected-dark.webp) |
| The reticle reading a protein | [Dark](instrument-desktop-reticle-dark.webp) |
| p53's page | [Desktop](instrument-desktop-protein-light.webp) · [Phone](instrument-phone-protein-light.webp) |

## The specimen loupe: chosen as the signature

A lens enlarges and names the proteins under it, so whole-map dots become readable without zooming. On a phone, a tap docks the lens below the whole map. The protein page is a plate, with the name set large and the structure beside it.

| View | Picture |
|---|---|
| Whole map, with the lens resting beside p53 | [Light](loupe-desktop-map-light.webp) |
| The lens over the receptor kinases | [Light](loupe-desktop-loupe-light.webp) · [Dark](loupe-desktop-loupe-dark.webp) |
| p53 selected on a phone | [Light](loupe-phone-selected-light.webp) |
| p53's page | [Desktop](loupe-desktop-protein-light.webp) · [Phone](loupe-phone-protein-light.webp) |

## The atlas: not chosen, apart from its callouts

The proteome as a place: rings of crowding, role and region names lettered along curves, and callouts with leader lines for a selected protein's neighbours. The neighbour callouts are adopted. The rings of crowding are not: they read as coastlines and suggest that shape and distance mean something, which the map cannot support.

| View | Picture |
|---|---|
| Whole map | [Light](atlas-desktop-map-light.webp) |
| p53 selected | [Desktop](atlas-desktop-selected-light.webp) · [Phone](atlas-phone-selected-light.webp) |
| p53's page | [Desktop](atlas-desktop-protein-light.webp) |

The three prototypes are kept, outside the repository, in the lead's ignored `build/design/prototypes/` folder. They are mockups, not code to reuse.
