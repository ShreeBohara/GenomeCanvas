# 18. An instrument with a loupe

Accepted 2026-12-19. This sets the direction of Phase 4, the interface. It keeps the plan's eight design rules (section 3.6) and every decision before it.

An independent review on 2026-12-03 found several problems with today's interface:
- The map takes 56% of a 1440 × 900 screen, and 26% of a phone with a protein selected.
- The whole proteome is a cloud of 1-pixel dots.
- Region names read like database output.
- The map barely responds: the key is inert, nothing deselects a protein, and a click at whole-map zoom selects a neighbour.
- "Compare shapes" jumps to a few thin outlines whose size and orientation, by our own method text, cannot be compared.
- The panel for a selected protein says more about sources than about the protein.

Three directions were prototyped from the full release: an instrument, an atlas and a specimen loupe. All three kept the map at 80% of the screen or more in every state their designers measured. [Pictures and measurements](../build/visuals/interface-direction/README.md)

**Build the instrument, and give it the loupe.**

- **The frame comes from the instrument.**
  - The map fills the window. A small command bar (the mark, the search, the theme) and a key float over it, with zoom controls and, once a protein is selected, a small locator map.
  - Floating panels drop detail in a fixed order rather than cover more than a fifth of the window.
  - Surfaces are neutral, and ink is the one accent, so the role colours are the only hues on screen.
  - A reticle snaps to the protein a click will select.
  - The key's rows highlight and filter a role, and its counts follow the view.
  - Every value carries a small mark of its kind.
- **The signature is the specimen's loupe.**
  - On a desktop, at whole-map zoom, a lens follows the pointer and shows the proteins under it enlarged, in their role colours and named.
  - On a phone, a tap docks the lens below the whole map, and a tap on a protein inside it selects that protein.
  - For a selected protein, the lens shows its neighbourhood.
  - In production the lens draws each protein's simplified AlphaFold backbone from the release ([decision 17](0017-show-simplified-backbones-on-the-map.md)), with names and dots first and outlines as their bytes arrive. It replaces "Compare shapes", whose name claimed a comparison the method does not support.
  - The lens is flat: a plain circle and hairlines, with no glass, bezel or glow.
- **Neighbours are named the atlas's way.**
  - A selected protein's nearest neighbours are named in ordered callouts with leader lines, one name per line, never folded into ranges such as "NFATC1–4" that hide names.
  - A scale cue on the map says that close together means similar sequences and that far apart means nothing.
- **The protein page is the specimen's plate.**
  - The name is set large in the serif, with the structure beside it above the fold and a small locator map.
  - Then the curated sentence, facts with their kinds, and the nearest neighbours as a row.
  - Provenance goes at the end.
- **Three typefaces, all under the SIL Open Font License and served from our own origin.**
  - IBM Plex Sans for the interface, with its condensed width for labels on the map.
  - IBM Plex Mono for identifiers, gene symbols and counts.
  - Newsreader for UniProt's prose and the protein page's title.
  - If one cannot be served that way, the foundation step picks the closest family for the same job and says why.
- **Motion.**
  - Flights take about 340 ms, zoom steps about 220 ms, and the lens settles or docks within 380 ms.
  - The reticle and the counts change at once.
  - Nothing moves under reduced motion.

**Not adopted.**
- The atlas's rings of crowding: they read as coastlines and suggest that shape and distance mean something. Its own designer named this its biggest risk.
- Its curved, letter-spaced names: slower to read and costly to set at whole-map zoom. Region names are straight, short and in sentence case.
- The instrument's practice of folding neighbours into ranges.

**Consequences.**
- The role colours keep their colour-vision tests. They must also keep 3:1 against the new map surface; the loupe's designer measured three of them just under it on that prototype's surface.
- The map engine keeps its two draws for the map. The lens is drawn as a separate layer from the positions and backbones the release already has.
- Region names come only from the release, from the region-names step. The prototypes' names are placeholders.
- The work runs as separate steps: the foundation; then the map screen and the protein page in parallel; then the loupe; then a walkthrough about biology.
- Risks to watch:
  - labels crowding in dense regions;
  - backbones arriving late in the lens;
  - phone readers not discovering the tap that opens the lens.
