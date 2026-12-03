"""Data tables for source-backed AlphaFold DB models in their independent frames."""

from forge.pipeline.schema import Column, TableSchema

ACCESSION = Column("accession", "string", "Primary reviewed UniProtKB accession.", "identifier")
FRAGMENT = Column(
    "fragment", "int32", "AlphaFold DB fragment number, starting at one.", "identifier"
)
SOURCES = ("alphafold-db", "uniprot")
COVERAGE = TableSchema(
    "structure_coverage",
    "One structure-coverage decision per reviewed human protein.",
    SOURCES,
    ("accession",),
    (
        ACCESSION,
        Column("status", "string", "single, fragments or missing.", "pipeline"),
        Column("reason_code", "string", "Why the release lacks a model.", "pipeline", True),
        Column("reason", "string", "Reader-facing explanation of the absence.", "pipeline", True),
        Column(
            "uniprot_link", "bool", "UniProtKB lists an AlphaFoldDB cross-reference.", "curated"
        ),
        Column("model_count", "int32", "Number of independent models.", "pipeline"),
        Column(
            "source_length",
            "int32",
            "Length of the checksum-verified source sequence.",
            "curated",
            True,
        ),
        Column(
            "current_length",
            "int32",
            "Canonical sequence length in this UniProtKB release.",
            "curated",
        ),
        Column(
            "whole_sequence_match",
            "bool",
            "Complete source and curated sequences match exactly.",
            "pipeline",
            True,
        ),
        Column(
            "differences",
            "string",
            "JSON edits from the complete source to the current sequence; see backbones-1.",
            "pipeline",
            True,
        ),
    ),
)
MODELS = TableSchema(
    "structure_models",
    "One independently predicted AlphaFold DB model, in its source frame.",
    SOURCES,
    ("accession", "fragment"),
    (
        ACCESSION,
        FRAGMENT,
        Column("start", "int32", "First residue in the source sequence (one-based).", "identifier"),
        Column("end", "int32", "Last residue in the source sequence (inclusive).", "identifier"),
        Column(
            "current_start",
            "int32",
            "First residue of the compared current sequence interval.",
            "identifier",
            True,
        ),
        Column(
            "current_end",
            "int32",
            "Last residue of the compared current sequence interval.",
            "identifier",
            True,
        ),
        Column(
            "origin",
            "string",
            "Model came from the proteome archive or a separately pinned supplement.",
            "identifier",
        ),
        Column(
            "source_crc64", "string", "Whole source sequence checksum from ModelCIF.", "identifier"
        ),
        Column(
            "sequence_version_date",
            "string",
            "UniProt sequence version date reported by ModelCIF.",
            "curated",
        ),
        Column("sequence", "string", "Source amino acid sequence of this model.", "curated"),
        Column(
            "sequence_match",
            "bool",
            "Matches the current whole sequence (single) or same-numbered window (fragment).",
            "pipeline",
        ),
        Column(
            "sequence_note",
            "string",
            "How this model compares with the current canonical sequence.",
            "pipeline",
        ),
        Column(
            "differences",
            "string",
            "JSON edits from the source piece to its compared interval in the current protein.",
            "pipeline",
        ),
        Column(
            "mean_plddt",
            "float64",
            "Arithmetic mean of per-residue pLDDT, on the original 0 to 100 scale.",
            "predicted",
        ),
        Column(
            "source_plddt_centi",
            "int32",
            "Global pLDDT reported by ModelCIF in hundredths.",
            "predicted",
        ),
        Column(
            "confidence_counts",
            "list<int32>",
            "Counts in very high, confident, low and very low bands.",
            "predicted",
        ),
        Column(
            "secondary_counts",
            "list<int32>",
            "Counts of helix, strand and other (including unassigned).",
            "predicted",
        ),
        Column(
            "radius_of_gyration_milli",
            "int32",
            "Unweighted C-alpha radius of gyration in thousandths of an angstrom, nearest integer.",
            "predicted",
        ),
        Column(
            "shortest_step_squared",
            "int64",
            "Minimum squared C-alpha step distance in millionths of a square angstrom.",
            "predicted",
            True,
        ),
        Column(
            "longest_step_squared",
            "int64",
            "Largest squared distance between consecutive C-alpha atoms in the same units.",
            "predicted",
            True,
        ),
        Column(
            "unusual_steps",
            "list<int32>",
            "Source residue starting each C-alpha step outside 2.8 to 4.5 angstroms.",
            "predicted",
        ),
        Column("sha256", "string", "SHA-256 of the uncompressed model byte range.", "pipeline"),
    ),
)
RESIDUES = TableSchema(
    "structure_residues",
    "Aligned per-residue arrays for one independent model, in source order.",
    ("alphafold-db",),
    ("accession", "fragment"),
    (
        ACCESSION,
        FRAGMENT,
        Column("start", "int32", "Source residue corresponding to array index zero.", "identifier"),
        Column(
            "plddt_centi",
            "list<int32>",
            "Predicted local confidence for each residue in hundredths of pLDDT.",
            "predicted",
        ),
        Column(
            "secondary",
            "string",
            "One character per residue: H helix, E strand, C other including unassigned.",
            "predicted",
        ),
    ),
)
BACKBONES = TableSchema(
    "structure_traces",
    "Internal stage cache for packed records. The atlas publishes these as backbones/1.",
    ("alphafold-db",),
    ("accession", "fragment"),
    (
        ACCESSION,
        FRAGMENT,
        Column(
            "record",
            "binary",
            "Source C-alpha positions and pLDDT encoded as backbones/1.",
            "predicted",
        ),
    ),
    internal=True,
)
