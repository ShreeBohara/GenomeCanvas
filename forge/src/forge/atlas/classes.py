"""The colour class: one of eight broad roles, other, or not classified, from curated keywords.

This is GenomeCanvas's own proposal, laid over curated data, and it needs review
by a biologist. UniProt does not group proteins this way; the rule below does.

The rule: walk the classes in the order listed; a protein takes the first class
one of whose keywords it carries. A protein that matches none takes "other" if
it has at least one keyword in UniProt's Molecular function or Biological
process categories, and "not classified" if it has none, which says the
curated record holds too little to classify it, not that the protein does
nothing.

The order settles proteins with several roles: a receptor that is also a
kinase is a receptor; a cytokine that acts in immunity is a signalling
molecule; an enzyme that binds DNA falls under gene regulation and DNA binding.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

OTHER: Final = "other"
NOT_CLASSIFIED: Final = "not_classified"
REVIEW_STATUS: Final = (
    "GenomeCanvas's proposal over UniProt's curated keywords; needs review by a biologist"
)
ROLE_CATEGORIES: Final = ("Molecular function", "Biological process")


@dataclass(frozen=True, slots=True)
class ColourClass:
    id: str
    label: str
    # Keyword id to the keyword's name as UniProt spells it, so a renamed or
    # reused id is caught by a check rather than silently changing the rule.
    keywords: Mapping[str, str]


CLASSES: Final[tuple[ColourClass, ...]] = (
    ColourClass(
        "signalling_molecule",
        "Signalling molecule",
        {
            "KW-0202": "Cytokine",
            "KW-0339": "Growth factor",
            "KW-0372": "Hormone",
            "KW-0527": "Neuropeptide",
            "KW-0504": "Morphogen",
            "KW-0497": "Mitogen",
        },
    ),
    ColourClass(
        "channel_transporter",
        "Channel or transporter",
        {
            "KW-0407": "Ion channel",
            "KW-1071": "Ligand-gated ion channel",
            "KW-0851": "Voltage-gated channel",
            "KW-0626": "Porin",
            "KW-0813": "Transport",
            "KW-0406": "Ion transport",
        },
    ),
    ColourClass(
        "receptor",
        "Receptor",
        {
            "KW-0675": "Receptor",
            "KW-0297": "G protein-coupled receptor",
            "KW-0807": "Transducer",
            "KW-0401": "Integrin",
        },
    ),
    ColourClass(
        "immune",
        "Immune system",
        {
            "KW-0391": "Immunity",
            "KW-1064": "Adaptive immunity",
            "KW-0399": "Innate immunity",
            "KW-1280": "Immunoglobulin",
        },
    ),
    ColourClass(
        "gene_regulation",
        "Gene regulation and DNA binding",
        {
            "KW-0238": "DNA-binding",
            "KW-0805": "Transcription regulation",
            "KW-0156": "Chromatin regulator",
            "KW-0010": "Activator",
            "KW-0678": "Repressor",
        },
    ),
    ColourClass(
        "enzyme",
        "Enzyme",
        {
            "KW-0378": "Hydrolase",
            "KW-0808": "Transferase",
            "KW-0560": "Oxidoreductase",
            "KW-0456": "Lyase",
            "KW-0413": "Isomerase",
            "KW-0436": "Ligase",
            "KW-1278": "Translocase",
            "KW-0418": "Kinase",
            "KW-0645": "Protease",
        },
    ),
    ColourClass(
        "rna_translation",
        "RNA processing and translation",
        {
            "KW-0694": "RNA-binding",
            "KW-0687": "Ribonucleoprotein",
            "KW-0689": "Ribosomal protein",
            "KW-0507": "mRNA processing",
            "KW-0508": "mRNA splicing",
            "KW-0648": "Protein biosynthesis",
            "KW-0396": "Initiation factor",
            "KW-0251": "Elongation factor",
        },
    ),
    ColourClass(
        "structural",
        "Structure and movement",
        {
            "KW-0206": "Cytoskeleton",
            "KW-0505": "Motor protein",
            "KW-0009": "Actin-binding",
            "KW-0514": "Muscle protein",
            "KW-0176": "Collagen",
            "KW-0416": "Keratin",
            "KW-0272": "Extracellular matrix",
        },
    ),
)

ALL_CLASSES: Final[tuple[tuple[str, str], ...]] = (
    *((c.id, c.label) for c in CLASSES),
    (OTHER, "Other"),
    (NOT_CLASSIFIED, "Not classified"),
)


@dataclass(frozen=True, slots=True)
class Assignment:
    class_id: str
    # The keyword that decided it, or null for other and not classified.
    keyword_id: str | None


def assign(keyword_ids: Sequence[str], role_keyword_ids: set[str]) -> Assignment:
    """Apply the rule to one protein's keyword ids.

    `role_keyword_ids` are the ids in the Molecular function and Biological process categories.
    """
    held = set(keyword_ids)
    for colour in CLASSES:
        for keyword_id in colour.keywords:
            if keyword_id in held:
                return Assignment(colour.id, keyword_id)
    if held & role_keyword_ids:
        return Assignment(OTHER, None)
    return Assignment(NOT_CLASSIFIED, None)


def rule_keywords() -> dict[str, str]:
    return {k: name for c in CLASSES for k, name in c.keywords.items()}
