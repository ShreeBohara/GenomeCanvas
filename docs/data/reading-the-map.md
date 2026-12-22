# Reading the map

*This text is written for visitors and will appear in the app.*

## What you are looking at

Each dot is one human protein: 20,324 of the 20,429 that UniProt's experts have
reviewed. Proteins are placed so that **proteins with similar sequences, and
usually similar jobs, sit close together**.

The placement comes from a language model of protein sequences called ProtT5.
It read each protein's chain of amino acids and summarised it as a list of
1,024 numbers, its *embedding*. UniProt computed these embeddings and publishes
them. GenomeCanvas then laid the proteins out on a flat page with a method
called t-SNE, which tries to keep each protein next to the proteins whose
embeddings are most like its own.

The map is a **prediction**, not a measurement. Nobody observed these positions.

## What nearness means

- **Close neighbours are alike.** When we hid the experimentally known
  functions of about 10,000 to 14,000 proteins and guessed them from each
  protein's ten nearest neighbours, the guesses were several times better than
  guessing the most common functions for everyone, for what a protein does and
  which processes it takes part in, and clearly better for where in the cell it
  works. For what a protein does and which processes it joins, about two
  thirds of that advantage comes from close relatives in the same family.
- **A tight cluster is usually a family** that shares an ancestor: kinases
  with kinases, smell receptors with smell receptors, histones with histones.
- **The colour is a broad role** (enzyme, receptor, channel or transporter, and
  so on), taken from the keywords UniProt's curators assign. It is
  GenomeCanvas's own grouping of those keywords, and a biologist has not yet
  reviewed it.

## What nearness does not mean

- **Distances between far-apart groups mean nothing.** Two clusters at opposite
  edges are not "more different" than two clusters a short way apart. The
  method keeps neighbours together and is free to arrange the groups
  themselves in any order.
- **Directions mean nothing.** Up, down, left and right are not axes of
  anything.
- **Close does not mean they work together.** Two neighbours may never meet in
  a cell. Proteins that do work together, in one complex or one pathway, are
  often far apart here because their sequences are different.
- **Close does not mean they are relatives in every case.** The model can place
  unrelated proteins together when their sequences share a pattern, such as a
  long repeated stretch or a membrane anchor.
- **The size of a cluster on the page** says little about how many proteins it
  holds or how varied they are.

## What is missing, and why

105 reviewed proteins have no place on the map, because UniProt publishes no
embedding for them. They are still in GenomeCanvas, in search and in lists,
each with its reason:

- **Three are too long.** Titin (34,350 amino acids), mucin-16 and mucin-3B are
  longer than the 12,000 that UniProt's computation could handle.
- **102 are second proteins of a gene, or have no gene of their own.** UniProt
  embedded one protein per gene. A gene that makes two distinct proteins,
  such as CDKN2A (p16 and ARF), has only one of them on the map; so do copies
  of old viral genes in the human genome, and a few short peptides.

Nothing is placed where it has no embedding, and no position is guessed.

## How far to trust it

The map keeps about half of each protein's ten closest neighbours among its
ten closest dots on the page; the rest are nearby but not the very closest.
The numbers, how they were measured, and how they compare with the other
layouts tried are published with every release, in its manifest, and in the
build report.

## Where the groups and their names come from

Proteins are grouped by their nearest neighbours in the full embedding, not by
how they look on the page: 135 groups. A group is named only by an annotation
(a UniProt keyword or family, or a Gene Ontology term a curator asserted) that
is clearly more common in it than across the whole map, after correcting for
the many comparisons made, and that at least a fifth of its members share.

Three more rules keep the names readable. Annotations that many unrelated
proteins carry, such as "Signal", "Coiled coil" or "Phosphoprotein", never name
a group. No two groups share a name: a name goes to the group where the larger
share of members carry it, and the other group takes its next annotation. And
names keep their vocabulary's words; a few long ones are shortened, and the
full annotation is shown beside them.

117 groups have a name. Eighteen have **no name** rather than a vague one:
in eight nothing passes the test, and their proteins are, on average, less well
studied than the rest; in five only broad annotations pass; and in five every
annotation that passes names another group that it fits better. The rule, the
list of broad annotations and every shortening, each with its reason, are
published with the release and await review by a biologist.

**Where a name stands.** Each name is written on one protein of its own group,
the one with the most of its own group among the 25 proteins nearest to it, so
the dots around a name are the ones it describes. For three of the 117 names
fewer than 20 of the 25 are its own, and for none fewer than 14. A group that
lies in several islands is named once, on its largest or densest one; the
others carry no name, and the page of a protein there still says its group.
The rule, with its ties, is in
[`docs/formats/groups-2.md`](../formats/groups-2.md).

