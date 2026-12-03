# 17. Show simplified backbones where neighbouring proteins have room

Accepted 2026-12-03. This amends the map portion of [decision 16](0016-show-independent-alphafold-models.md). The protein page still uses every deposited C-alpha coordinate in its own frame.

The p53 marker study found that a single 32-pixel picture hid two neighbours. The new spike used the full checked coordinates and tested all 20,075 placed single models on this Mac. A batched WebGL2 drawing fit within two draw calls. Switching graphics APIs would add a second implementation without addressing the overlap. [Measured spike and reduction comparison](../build/reports/map-shape-spike.md)

For the map, preserve the deposited axes and sequence order. Translate to the bounding-box centre, apply one uniform scale, quantize all three axes and keep up to 32 or 64 original vertices. Preserve the endpoints and preferentially keep turns. Exact integer comparisons and specified ties make the choices reproducible. A flat projection preserves neither depth nor molecular scale. Similarity of screen outlines depends on orientation. The atlas makes no alignment or fold-equivalence claim. [Map shape format](../formats/map-shapes-1.md)

The full 5.93 MB pack is spatially grouped. A zoomed view can authenticate the relevant byte ranges independently. The point map paints first. Crowding is measured against every placed centre, including points with no single model. Only a placed single model with room for its outline may become a shape. Role colour stays consistent as the dot changes into a backbone. The individual structure viewer gives confidence by residue.

The release retains the separately predicted pieces for individual inspection and records why some proteins have no model or map position. A protein predicted using an older sequence retains the source model's own coordinates. These constraints apply to both the offline sample and the full atlas.

The final map uses a 32 CSS-pixel outline once neighbouring centres clear 36 pixels. With 68 pixels of clearance it can grow to 64 pixels. At p53’s comparison camera all three neighbours fit on the 375-pixel screen. Three closer zoom steps enlarge all three. [Phone and desktop examples](../build/visuals/map-shapes/README.md)
