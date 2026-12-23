# GenomeCanvas

**A free, open atlas of the human proteome.** It takes all 20,429 human proteins
that UniProt has reviewed, arranges them on a map where nearby points suggest
similar sequences, and gives each a page that says what is known about it and
where that comes from.

**Nothing is hosted yet.** There is no public address. To try it, run it on your
own computer: the short version takes [three commands](#run-it-on-your-computer).

![A map of human proteins that fills the window, drawn as dots and coloured by broad biological role, with names over groups of similar proteins; a search bar, a key to the roles and the zoom controls float over it](docs/images/map.png)

*The whole map, pictured on 23 December 2026. Positions are computed from
UniProt's sequence embeddings: they suggest likeness and are not a measurement.*

## What works today

- **A map of 20,324 proteins.** The other 105 have no sequence embedding, are
  listed with the reason, and can still be searched. Choose a protein, and those
  of its ten closest by sequence that are in view are named beside it. Choose a
  role, and the others fade. Zoom into a neighbourhood and, where there is room,
  dots become simplified outlines of predicted structures.
- **Search** by gene symbol, accession or any other name on record at UniProt
  or HGNC, the committee that names human genes: HER2 finds ERBB2, and
  bradykinin finds KNG1, the protein it is cut from.
- **A page for each protein:** a predicted structure you can rotate, coloured by
  the model's confidence; UniProt's sentence on what the protein does, with its
  evidence, or a statement that there is none (17,361 have one and 3,068 do
  not); sequence features; and its length beside all the others.
- **One two-step walkthrough**, from p53 to titin, which shows the evidence at
  each step and can be saved as a single file to read offline.
- **Links that stay true:** a link to a protein can follow the current edition
  of the data or keep to the one you read. A link to the map opens on the same
  protein, roles and part of the map.

## What does not work yet

- It is not hosted.
- There is one walkthrough, not a library of them, and nothing that answers
  questions.
- There are no interaction networks or pathways, and disease is only what
  UniProt's own entry says.
- Search knows only the names on record: alpha-SMA finds nothing, and EGF
  receptor lists other proteins but not EGFR.
- A structure is a prediction of one chain, not an experiment. 214 very long
  proteins are predicted in separate pieces, 46 have no model, and 42 models
  were made from an older sequence; each page says which applies.
- The data is not published as a download. You build it yourself.

Nothing here is for medical or clinical use.

## Run it on your computer

You need [Node](https://nodejs.org) 20.19 or later with corepack (it comes with
Node up to version 24) and [uv](https://docs.astral.sh/uv/) 0.11.29 or later.
Nothing is installed outside the project folder, apart from the tools' own
caches. Clone this repository; if you do not see an `apps/web` folder, run
`git switch v2`. Then, saying yes if corepack asks to download pnpm:

```bash
corepack pnpm install --frozen-lockfile
```

```bash
(cd forge && uv sync --frozen)
```

```bash
corepack pnpm dev
```

Open <http://localhost:5173>. That address works only on the computer that is
running the app.

- `corepack pnpm dev` shows a **sample of 200 proteins**, built from files in
  the repository. It downloads nothing beyond the packages the first two
  commands fetch, about 900 MB on disk.
- `corepack pnpm dev:full` shows **all the proteins**. It downloads 5.43 GB of
  source files once, 5.18 GB of it the AlphaFold archive, whose host can be
  slow. Allow about 8 GB of free disk.

Every other command, including the tests, is in
[`docs/commands.md`](docs/commands.md).

## How it is built

Compute everything beforehand, serve files, search in the browser.

- A pipeline in Python (`forge/`, with DuckDB and Parquet) turns pinned copies
  of the sources into data files. The same inputs give the same bytes.
- The app (`apps/web/`, TypeScript, React, three.js on WebGL 2) reads those
  files and does its own search and drawing.
- One small Cloudflare Worker serves the app and the files. There is no database
  and no backend server.

AI coding agents wrote version 2 under the owner's direction. Each step has a
written order, a report and a separate check, all in
[`docs/build/`](docs/build/STATUS.md). The decisions and what they rejected are
in [`docs/adr/`](docs/adr/README.md).

## Where the data comes from

| Source and licence | Used for |
|---|---|
| [UniProtKB/Swiss-Prot](https://www.uniprot.org/help/license) 2026_04, CC BY 4.0 | Names, sequences, features, function |
| [UniProt ProtT5 embeddings](https://www.uniprot.org/help/embeddings) 2026_04, CC BY 4.0 | Positions on the map |
| [AlphaFold DB](https://alphafold.ebi.ac.uk/download) v6, CC BY 4.0 | Predicted structures |
| [HGNC](https://www.genenames.org/about/license/) 2026-10-06, CC0 | Gene symbols and other names |

The exact files are pinned in
[`forge/downloads.lock.json`](forge/downloads.lock.json). Each source's licence
and required attribution is in [`forge/sources.yaml`](forge/sources.yaml), and
none is used until its licence has been read.
[How far to trust the map](docs/data/reading-the-map.md) is measured and written
down.

## Licence

The code is under [Apache-2.0](LICENSE). The data GenomeCanvas builds is under
CC BY 4.0, keeping the sources' attributions. [Details](docs/licensing.md).

## More

[Where the project stands and what comes next](PROJECT.md) ·
[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

The first version, with 54 proteins, is frozen at tag `v1.0.0`.
