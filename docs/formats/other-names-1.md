# Other names, version 1

The names a protein or its gene goes by besides its gene symbol and its
recommended name, HER2 for ERBB2 and p38 for MAPK14, and the names of the parts
it is cut into or includes, bradykinin in KNG1. A reader searches with them.
Written by `_other_names_document` in `forge/src/forge/atlas/release.py` from
the table `other_names`; the rules are in
`forge/src/forge/identity/other_names.py`. Media type in the manifest:
`"format": "other-names/1"`, under the key `other-names`. File extension:
`.json`.

The file is one of its own, and not part of the protein index, because most
visits never search. The app asks for it when the reader first goes to the
search field.

## Document

```json
{"format": "other-names/1",
 "kind": "curated",
 "names": [["HER2", 9, "NEU", 9, "CD340", 10], [], …],
 "sources": [
  {"bit": 1, "id": "uniprot_gene", "label": "UniProt gene name", "of": "protein", "source": "uniprot", "what": "…"},
  {"bit": 2, "id": "uniprot_protein", "label": "UniProt protein name", "of": "protein", "source": "uniprot", "what": "…"},
  {"bit": 4, "id": "hgnc_symbol", "label": "HGNC approved symbol", "of": "protein", "source": "hgnc", "what": "…"},
  {"bit": 8, "id": "hgnc_alias", "label": "HGNC alias", "of": "protein", "source": "hgnc", "what": "…"},
  {"bit": 16, "id": "hgnc_previous", "label": "HGNC previous symbol", "of": "protein", "source": "hgnc", "what": "…"},
  {"bit": 32, "id": "uniprot_cut_product", "label": "UniProt cut product", "of": "part", "source": "uniprot", "what": "…"},
  {"bit": 64, "id": "uniprot_included_domain", "label": "UniProt included domain", "of": "part", "source": "uniprot", "what": "…"}]}
```

`names` has one list per protein, in the release's row order: a name, the sum
of the `bit`s of the sources that give it, the next name, and so on. An empty
list is a protein with no other name. In the example "HER2" comes from
1 + 8, UniProt's gene names and HGNC's aliases.

`of` says what a source's names are for. "protein" is the whole protein, which
may be shown as "also called" the name. "part" is a chain or peptide the
protein is cut into, or a domain it includes, and the protein is **not** called
that: KNG1 contains bradykinin, and CAD contains an aspartate
carbamoyltransferase. "Contains" is true of both kinds, and the label says
which one it is. A name with sources of both kinds is a name of the protein:
POMC is recorded as "ACTH" and is also cut to give it.

`kind` is `curated`: people at UniProt and HGNC recorded every name. `source`
is a key of the manifest's `sources`, which holds the version and the licence.
`label` is the text to show beside a name, and a name is never shown without it.

## Which names are in it

- Every gene synonym, ORF name and further gene name, and every other full and
  short protein name, that the pinned UniProt release records for the protein.
- Every alias and previous symbol, and the approved symbol where UniProt shows
  another, from the pinned HGNC release. They are used only where HGNC says the
  gene encodes the protein or where the two sources settled on that one gene.
  A gene they disagree on lends no name.
- Every name UniProt gives to what the protein is cut into (its `component`,
  1,373 products) and to a domain it includes (its `domain`, 177 of them, most
  often an enzyme within a longer protein). They are on 740 proteins, and come
  from the table `part_names`. They are in no other file a reader fetches.
- A name that is the protein's own symbol or recommended name, ignoring
  capitals, is left out. Names that differ only in capitals are one name, spelled
  as the first source in the list above spells it.
- Names that differ in a hyphen or a space stay apart, because the difference
  can decide which protein is meant.
- A name that several proteins carry is listed under each of them.

No name is typed into the Forge or the app. A name that neither source
records does not find its protein. "hTERT" for TERT, "RORgt" for RORC,
"alpha-SMA" for ACTA2 and "EGF receptor" for EGFR are four that do not.

How a search ranks these names is written in `packages/query/src/search.ts`.

**Size.** All names are in the file, 2.03 MB and 655 KB gzipped for the full
map, of which the names of parts are 20 KB gzipped. Without those, names of up to 30 characters alone would take 430 KB gzipped, up to 20
characters 336 KB, up to 12 characters 285 KB. The longer names are the ones a
reader pastes from a paper, such as "Mitogen-activated protein kinase p38
alpha", and the file is fetched once, by readers who search.

## Rules a reader enforces

- The bytes match the manifest's hash and length.
- `format` is `other-names/1` and `kind` is `curated`.
- `names` has exactly one list per row of the release.
- Each list alternates a name that is not blank and has no line break with a
  whole number from 1 to the sum of every bit.
- `sources` has at least one entry; entry `i` has the bit 2^`i`, an `id`, a
  `label`, and an `of` that is "protein" or "part".

An edition whose manifest has no `other-names` entry was published before this
file was. It opens as it did, and its proteins are found by symbol, accession
and recommended name.
