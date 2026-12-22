# The atlas release, version 1

What the app reads to draw the real proteome on the similarity map. Built by
`python -m forge build --profile sample|full --out <tables> --atlas-out <atlas>`
as `atlas-sample` (the 200-protein sample, built offline in CI) and `atlas-full`
(every reviewed human protein).

It is in the same family as Phase 1's `release/0` (see `points-v0.md`): a folder
of data files named `<stem>.<first 16 hex digits of the file's SHA-256>.<ext>`
plus `manifest.json`, the only fixed name, written last. The Worker route and the
shared naming rule (`packages/protocol/src/release-files.ts`) apply unchanged.
JSON files are UTF-8 with sorted keys; data files are JSON without indentation,
the manifest with two-space indentation.

## One row order

Every per-protein file has **one row per reviewed human protein, sorted by
accession**, so row `i` is the same protein in the points, the index and the
vectors. Proteins without a position keep their row.

| Key in `files` | Format | Document |
|---|---|---|
| `points` | `points/1` | [`points-v1.md`](points-v1.md) |
| `proteins` | `protein-index/1` | below |
| `groups` | `groups/2` | [`groups-2.md`](groups-2.md); earlier editions wrote [`groups/1`](groups-1.md) and `groups/0`, below |
| `vectors` | `vectors-q8/0` | [`vectors-q8-v0.md`](vectors-q8-v0.md) |
| `unplaced` | `unplaced/0` | below |
| `other-names` | `other-names/1` | [`other-names-1.md`](other-names-1.md): the names proteins are also known by, and those of their parts, read when a reader searches |
| `closest`, `closest-pack` | `closest-directory/1`, `closest-pack/1` | [`closest-1.md`](closest-1.md): each protein's ten closest by its whole vector |
| `structure-N` | `structure-index/1` | [Model identity, status and range](backbones-1.md) for up to 256 consecutive proteins |
| `backbones` | `backbones/1` | [Exact C-alpha positions and residue confidence](backbones-1.md) |

`structure-N` and `backbones` first appear in editions with structure evidence, and `other-names` and the `closest` files in editions after it. A saved edition that predates them still opens with its original evidence.

## manifest.json: `release/1`

| Field | Meaning |
|---|---|
| `format` | `"release/1"` |
| `release` | `"atlas-sample"` or `"atlas-full"` |
| `profile` | `"sample"` or `"full"` |
| `sample` | `true` for the sample, `false` for the full profile |
| `sample_notice` | present when `sample` is true: the sentence a reader must see |
| `row_count` | rows in every per-protein file |
| `placed_count` | rows with a position |
| `categories` | the colour classes, in byte order: `[{"id", "label"}]`, ten of them |
| `category_rule` | the rule that assigns them, with each class's keywords and the review status |
| `files` | per key above: `path`, `bytes`, `sha256` (full), `format` |
| `first_paint` | the points file's size against the 200,000-byte target |
| `map` | how the map was made and how far to trust it: `compression`, `layout` (method, choice rule, the comparison table), `groups`, `function_transfer`, `provenance` of each pinned derived artifact (command, inputs, libraries, path, SHA-256), and `kind: "predicted"` |
| `limits` | sentences that must be shown wherever the map is: what nearness does and does not mean |
| `sources` | each source's licence, licence URL, attribution, version and the pinned inputs read |
| `tables` | the table release built alongside (`tables-<profile>`) and the Forge's code fingerprint |

A reader checks each file's length and SHA-256 before decoding, and refuses a
file whose `format` is not the one it knows.

The uploader can also store a gzip transport for atlas index, groups, other-names and
unplaced files at least 64 KiB long if compression makes them smaller. Clients
that can decompress gzip may request `?encoding=gzip` on the file URL. A
compressed response has media type `application/gzip`. If that copy has never
been uploaded, the Worker sends the original representation and asks the client
to revalidate it. The reader limits decompression to the original declared size,
checks the original bytes against the manifest and then parses them. The
canonical URLs continue to serve the original files and their byte ranges.

## protein-index/1

```json
{"format": "protein-index/1", "rows": [
  {"accession": "A0A024R1R8", "annotation_score": 2, "category": "other",
   "gene_symbol": "TMA7B", "group": 41, "length": 64,
   "name": "Translation machinery-associated protein 7B"}, …]}
```

| Key | Type | Meaning |
|---|---|---|
| `accession` | string | UniProt accession; rows are sorted by it |
| `gene_symbol` | string or null | UniProt's gene symbol; null for 148 proteins that have none |
| `name` | string or null | UniProt's recommended name |
| `category` | string | the colour class id, one of the manifest's `categories` |
| `annotation_score` | 1–5 or null | UniProt's annotation score: how much is recorded, not how true it is |
| `length` | integer | residues in the canonical sequence |
| `group` | integer or null | the protein's group (see [`groups-2.md`](groups-2.md)); null when not placed |

Changes from `protein-index/0`: adds `annotation_score`, `length` and `group`;
`gene_symbol` and `name` may be null; `category` is a colour class id.

## groups/0

Written by editions before the readable names; a reader still reads it
(decision record 15). New editions write [`groups/2`](groups-2.md).

```json
{"format": "groups/0", "rule": {…}, "groups": [
  {"group": 0, "size": 612, "centre": [12.5, -3.25],
   "label": "G-protein coupled receptor 1 family", "label_term_id": "family:…",
   "label_source": "family", "terms": [{"rank": 1, "term": "…", "term_id": "…",
   "source": "family", "count": 380, "fold": 21.4, "p_value": 0.0, "q_value": 0.0}, …]}, …]}
```

- `group` numbers groups from 0 by size, largest first, in the full map. In the
  sample, sizes count only the sample's members.
- `centre` is the mean position of the members, for placing a label.
- `label` is null when no annotation passes the test in `rule`: q at most 0.01
  (Benjamini–Hochberg over every test in the release), at least twice as common
  as on the whole map, and at least three members; and it must be carried by at
  least a fifth of the group's members (`coverage_min`). A null label is shown as
  no label, never replaced by a guess.
- `terms` lists up to five terms that pass all four rules, best first; `source` is `family`
  (UniProt sequence similarity), `keyword` (UniProt keyword) or `go` (a GO term
  asserted by a curator). `p_value` can be 0.0 when it is below the smallest
  double; `q_value` likewise.

## unplaced/0

```json
{"format": "unplaced/0", "rows": [
  {"accession": "Q8WZ42", "row": 17004, "reason_code": "longer_than_12000",
   "reason": "Longer than 12,000 residues. …", "same_gene_placed": []}, …]}
```

One entry for every protein whose points row is NaN, in row order. `row` is its
row in every per-protein file. `reason_code` is `longer_than_12000`,
`not_in_gene_set` or `unexplained`; `reason` is the sentence a reader sees.
`same_gene_placed` lists placed proteins with the same gene symbol, so the
interface can say "this gene's main protein is on the map".

## Retaining an edition

The upload command verifies and writes the content-named files first, then saves
the original manifest bytes as `manifest.<full-lowercase-sha256>.json` in the
same release folder. It verifies this object before replacing `manifest.json`,
the alias for ordinary atlas browsing. Both manifest files refer to the same
data objects. Retained manifests and data objects use immutable caching.
Publishing a later release leaves earlier objects in place.

Retention starts with an upload using this format and depends on keeping those
objects in the bucket. Re-upload an existing edition before replacing its alias
to retain it. A pre-upgrade source can still serve a linked step from its alias
when the retained manifest is absent and the alias bytes match the reviewed digest.

## Changes

A new version gets a new number and a new document.
