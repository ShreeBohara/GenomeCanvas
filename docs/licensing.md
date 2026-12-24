# Licensing

GenomeCanvas has three kinds of material, and each has its own terms. The owner
approved this scheme on 25 November 2026 (decision record
[10](adr/0010-licensing.md)).

| Material | Licence | Where |
|---|---|---|
| Source code in this repository | Apache-2.0 | [`LICENSE`](../LICENSE), [`NOTICE`](../NOTICE) |
| The released dataset | CC BY 4.0 | Each release's manifest, from Phase 2 |
| A separate share-alike layer | The share-alike licence of its sources, for example CC BY-SA 3.0 for ChEMBL | Its own folder and licence file, from Phase 2 |

## Why the share-alike layer is separate

Share-alike terms pass on to anything built from the data. If share-alike rows
were mixed into the main dataset, the whole dataset would become share-alike.
Data that reaches GenomeCanvas through Open Targets is covered by Open Targets'
CC0 release; anything taken from ChEMBL directly goes in the separate layer.

## The licence ledger

Every source is recorded in [`forge/sources.yaml`](../forge/sources.yaml): its
version, URL, licence, licence URL, the date the licence was read, and the
attribution it requires. A licence counts as verified only when someone has read
the licence page or file; until then the ledger says the licence is unknown and
the source may not be used.

Check it with:

```bash
corepack pnpm check:py
```

or on its own, from `forge/`:

```bash
uv run python -m forge.ledger check
```

The check fails if a verified licence was last read more than 180 days ago, or if
a source marked as in use is not verified. The app's Sources page will be
rendered from it.

### The rule at build time

Every stage of the Forge declares the ledger sources it reads. `python -m forge
build` refuses to run any stage if one of those sources has no valid row, is
not verified, or is not marked in use, and a stage may not read a pinned file
belonging to a source it has not declared. Each table release embeds the
licence, licence URL, date checked and attribution of every source it used in
its `manifest.json`.

### Sources in use

| Source | Since | Licence | What is taken |
|---|---|---|---|
| UniProtKB/Swiss-Prot, release 2026_04 | Step 2A | CC BY 4.0 ([read 2026-11-25](https://www.uniprot.org/help/license)) | Every reviewed human entry: names, sequences, features, GO terms, comments, keywords, cross-references; annotation scores |
| UniProt ProtT5 embeddings, human reference proteome, and its one-protein-per-gene list; the keyword vocabulary (2026_04) | Step 2D | CC BY 4.0, the same UniProt licence; the embeddings README states it again | The per-protein embeddings for the similarity map and compact vectors; the proteome list, to explain which proteins have none; keyword categories, for colour classes and group labels |
| HGNC complete set, 2026-10-06 | Step 2A | CC0 ([read 2026-11-25](https://www.genenames.org/about/license/)) | Approved symbols and their Ensembl genes, for the identity crosswalk |
| AlphaFold Protein Structure Database, v6 | 2026-12-02 | CC BY 4.0 ([read 2026-12-02](https://alphafold.ebi.ac.uk/download)) | For each model: C-alpha coordinates, confidence, DSSP states and the sequence they belong to. Predictions are for theoretical modelling and have not been validated for clinical use |

All three are compatible with releasing the dataset under CC BY 4.0; UniProt's
and AlphaFold DB's attributions are carried into every release manifest that
uses them. The committed sample snapshots carry the same attributions in
`forge/snapshots/README.md`.

## Typefaces the app serves

The app serves three typefaces from its own origin (decision record
[18](adr/0018-an-instrument-with-a-loupe.md)). The files sit in
[`packages/ui/fonts/`](../packages/ui/fonts/), copied unchanged from the npm
packages that [`sources.json`](../packages/ui/fonts/sources.json) names by
`node packages/ui/scripts/fetch-fonts.mjs`, which checks each package against the
integrity the registry published and each file against its recorded digest. The
UI package's tests check the digests on every run.

| Typeface | Files served | Package | Licence |
|---|---|---|---|
| IBM Plex Sans, IBM Plex Sans Condensed, IBM Plex Mono | IBM's own Latin-1 subsets: Sans 400 and 600, Sans Condensed 600, Mono 400 and 600 | `@ibm/plex-sans` 2.0.0, `@ibm/plex-sans-condensed` 3.0.0, `@ibm/plex-mono` 2.5.0 | SIL Open Font License 1.1; Copyright 2017 IBM Corp. with Reserved Font Name "Plex" ([text](../packages/ui/fonts/LICENSE-IBM-Plex.txt)) |
| Newsreader | Fontsource's Latin subset at the 16 pt optical size: 400 and 400 italic | `@fontsource/newsreader` 5.3.1 | SIL Open Font License 1.1; Copyright 2020 The Newsreader Project Authors, no reserved name ([text](../packages/ui/fonts/LICENSE-Newsreader.txt)) |

The reserved name decides how the files may be cut. Under the OFL a subset is a
Modified Version, and a Modified Version may not carry a Reserved Font Name. So
Plex is served only in the subsets IBM publishes, byte for byte; a tighter cut
would have to be renamed. Google's copy of Plex, which Fontsource repackages,
keeps the same reserved name, which is why Plex does not come from there.
Newsreader reserves no name. Each Plex file carries the licence text in its name
table; the Newsreader files carry the copyright and the licence's address, and
the full text is in the repository beside them. The packages are not
dependencies: IBM's run a telemetry script when installed, and the app needs
seven files.

## Left out for licence reasons

DisGeNET (non-commercial, share-alike, paid for products), AlphaFold 3 outputs
(non-commercial, share-alike), OMIM, DrugBank and PhosphoSitePlus.
