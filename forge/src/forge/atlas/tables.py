"""The similarity map's tables: one declaration per table, the single source of their meaning."""

from __future__ import annotations

from typing import Final

from forge.pipeline.schema import Column, TableSchema

SOURCE: Final = ("uniprot",)

_ACCESSION = Column(
    "accession",
    "string",
    "The protein's primary UniProtKB accession, for example P38398.",
    "identifier",
)
_GROUP = Column(
    "group",
    "int32",
    "The protein's group on the map: a Louvain community of the embeddings' "
    "nearest-neighbour graph, numbered from 0 by size, largest first.",
    "predicted",
)

EMBEDDING_COVERAGE: Final = TableSchema(
    name="embedding_coverage",
    description="One row per reviewed human protein: whether UniProt's ProtT5 embeddings file "
    "holds a vector for it, and if not, why not.",
    sources=SOURCE,
    key=("accession",),
    columns=(
        _ACCESSION,
        Column(
            "embedded",
            "bool",
            "True when the embeddings file holds a vector for this protein.",
            "pipeline",
        ),
        Column(
            "vector_sha256",
            "string",
            "SHA-256 of the vector's 2,048 bytes as UniProt stores them (1,024 little-endian "
            "half-precision values). Null when there is no vector.",
            "pipeline",
            nullable=True,
        ),
        Column(
            "reason_code",
            "string",
            "Why there is no vector: longer_than_12000, not_in_gene_set or unexplained. Null "
            "when there is one.",
            "pipeline",
            nullable=True,
        ),
        Column(
            "reason",
            "string",
            "The same reason in plain words, as a reader sees it. Null when there is a vector.",
            "pipeline",
            nullable=True,
        ),
        Column(
            "same_gene_embedded",
            "list<string>",
            "For a protein without a vector: proteins with the same gene symbol that have one, "
            "and so are on the map. Empty otherwise.",
            "pipeline",
        ),
    ),
)

COMPACT_VECTORS: Final = TableSchema(
    name="compact_vectors",
    description="Each embedded protein's vector, projected to 256 values and rounded to one "
    "signed byte each, for nearest-neighbour search in the browser.",
    sources=SOURCE,
    key=("accession",),
    columns=(
        _ACCESSION,
        Column(
            "vector",
            "binary",
            "256 signed bytes: the ProtT5 vector times the pinned projection, scaled so the "
            "largest magnitude is 127. Compare two with cosine similarity.",
            "predicted",
        ),
    ),
)

COLOUR_CLASSES: Final = TableSchema(
    name="colour_classes",
    description="The colour class of each protein on the map, by GenomeCanvas's proposed rule "
    "over UniProt's curated keywords. A proposal that needs review by a biologist.",
    sources=SOURCE,
    key=("accession",),
    columns=(
        _ACCESSION,
        Column(
            "class_id",
            "string",
            "One of eight roles, or other, or not_classified (see the rule in the release "
            "manifest and in forge/src/forge/atlas/classes.py).",
            "pipeline",
        ),
        Column("class_label", "string", "The class in a reader's words.", "pipeline"),
        Column(
            "deciding_keyword_id",
            "string",
            "The UniProt keyword that placed the protein in its class. Null for other and not "
            "classified.",
            "curated",
            nullable=True,
        ),
    ),
)

MAP_POSITIONS: Final = TableSchema(
    name="map_positions",
    description="Each protein's position on the similarity map, read from the pinned layout. "
    "A protein without an embedding has no position.",
    sources=SOURCE,
    key=("accession",),
    columns=(
        _ACCESSION,
        Column("placed", "bool", "True when the protein has a position.", "pipeline"),
        Column(
            "x",
            "float32",
            "Horizontal position in map units. Only nearness to close neighbours means "
            "anything; distances between far-apart groups do not. Null when not placed.",
            "predicted",
            nullable=True,
        ),
        Column(
            "y",
            "float32",
            "Vertical position in map units, read like x. Null when not placed.",
            "predicted",
            nullable=True,
        ),
        Column(
            _GROUP.name,
            _GROUP.type,
            _GROUP.description + " Null when not placed.",
            _GROUP.kind,
            nullable=True,
        ),
        Column(
            "pinned_vector_sha256",
            "string",
            "The SHA-256 of the vector the pinned layout was computed from, as the layout "
            "records it. A check refuses the layout unless it equals embedding_coverage."
            "vector_sha256. Null when not placed.",
            "pipeline",
            nullable=True,
        ),
    ),
)

GROUPS: Final = TableSchema(
    name="groups",
    description="The groups of the map, with their names. A group is named only by an "
    "annotation significantly over-represented in it, chosen by the naming rule in "
    "forge.atlas.names; otherwise it has no name.",
    sources=SOURCE,
    key=("group",),
    columns=(
        _GROUP,
        Column("size", "int32", "How many proteins in this release are in the group.", "pipeline"),
        Column(
            "place_accession",
            "string",
            "The member the group's name stands on: the one with the most of its own group among "
            "the placed proteins nearest to it (the rule is in forge.atlas.places).",
            "pipeline",
        ),
        Column("place_x", "float32", "That member's x on the map.", "predicted"),
        Column("place_y", "float32", "That member's y on the map.", "predicted"),
        Column(
            "place_nearest",
            "int32",
            "How many placed proteins nearest to that member were looked at, itself included: 25, "
            "or all of them on a smaller map.",
            "pipeline",
        ),
        Column("place_own", "int32", "How many of those belong to the group.", "pipeline"),
        Column(
            "label",
            "string",
            "The group's name as a reader sees it: its most significant over-represented "
            "annotation that is not a broad term and does not describe another group better. "
            "Null when no annotation qualifies.",
            "pipeline",
            nullable=True,
        ),
        Column(
            "label_term_id",
            "string",
            "Identifier of the name's term: a keyword id, a GO id, or family: and the family "
            "name. Null with the name.",
            "identifier",
            nullable=True,
        ),
        Column(
            "label_source",
            "string",
            "Where the name's term comes from: family, keyword or go. Null with the name.",
            "pipeline",
            nullable=True,
        ),
        Column(
            "label_term",
            "string",
            "The name's term in its vocabulary's own words, kept beside a capitalised or "
            "reworded name. Null with the name.",
            "curated",
            nullable=True,
        ),
        Column(
            "label_wording",
            "string",
            "How the name's words relate to the term's: verbatim (the same), capitalised (a "
            "capital first letter only) or reworded (GenomeCanvas's shorter wording, with its "
            "reason in forge.atlas.names). Null with the name.",
            "pipeline",
            nullable=True,
        ),
    ),
)

GROUP_TERMS: Final = TableSchema(
    name="group_terms",
    description="Every over-representation test behind the group names: one row per group "
    "and annotation carried by at least one member.",
    sources=SOURCE,
    key=("group", "source", "term_id"),
    columns=(
        _GROUP,
        Column("source", "string", "family, keyword or go.", "pipeline"),
        Column("term_id", "string", "The term's identifier.", "identifier"),
        Column("term", "string", "The term in UniProt's words.", "curated"),
        Column("count", "int32", "Members of the group that carry the term.", "pipeline"),
        Column("group_size", "int32", "Members of the group.", "pipeline"),
        Column("background_count", "int32", "Placed proteins that carry the term.", "pipeline"),
        Column("background_size", "int32", "Placed proteins.", "pipeline"),
        Column(
            "fold",
            "float64",
            "How many times more common the term is in the group than on the whole map.",
            "pipeline",
        ),
        Column(
            "p_value",
            "float64",
            "One-sided hypergeometric p-value of at least this many carriers.",
            "pipeline",
        ),
        Column(
            "q_value",
            "float64",
            "Benjamini-Hochberg q-value over every test in the release.",
            "pipeline",
        ),
        Column(
            "significant",
            "bool",
            "True when q is at most 0.01, fold at least 2 and count at least 3.",
            "pipeline",
        ),
        Column(
            "rank",
            "int32",
            "Rank among the terms that can label the group (significant and carried by at "
            "least a fifth of its members), from 1, the most significant. Null otherwise.",
            "pipeline",
            nullable=True,
        ),
    ),
)

# The pinned layout file under forge/derived/. Not a stage output: the build reads it.
PINNED_MAP: Final = TableSchema(
    name="pinned_map",
    description="A pinned similarity layout: one row per embedded protein.",
    sources=SOURCE,
    key=("accession",),
    columns=(
        _ACCESSION,
        Column(
            "vector_sha256",
            "string",
            "SHA-256 of the 2,048 bytes of the vector this position was computed from.",
            "pipeline",
        ),
        Column("x", "float32", "Horizontal position.", "predicted"),
        Column("y", "float32", "Vertical position.", "predicted"),
        _GROUP,
    ),
)
