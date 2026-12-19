"""Give each group of the map a name a newcomer can read and a biologist can trace.

The enrichment test (forge.atlas.groups) ranks the terms that can label each
group. The name is chosen from that ranking by four rules:

1. **Broad terms never name a group.** BROAD_TERMS lists annotations that many
   unrelated proteins carry: sequence features and modifications such as
   Signal or Phosphoprotein, compartments as wide as the cytoplasm, and GO
   terms known to say little about function. A group named by one tells a
   reader almost nothing, and five groups were called "Signal". The terms stay
   in the evidence behind each name; they are only kept off the map.
2. **No two groups show the same name.** Each group asks for its terms in the
   test's order. When two groups ask for the same name, the group where the
   larger share of members carry it keeps it, and the other asks for its next
   term (equal shares go to the smaller p-value, then the lower group number).
   This is the deferred-acceptance procedure of Gale and Shapley: the result
   does not depend on the order in which groups ask, and no group would rather
   hold a name that describes it better than the group holding it.
   Names are compared ignoring case, hyphens and spacing, so UniProt's
   "Mitochondrion" and GO's "mitochondrion" count as one name.
3. **A group left with no term has no name.** Its candidates were all broad,
   or all name other groups better; an empty name is the honest answer.
4. **Words are the vocabulary's.** A name whose first word is all lower case
   gets a capital first letter and nothing else. A few long names are
   shortened by REWORDINGS, each row with its reason: that wording is
   GenomeCanvas's, and the release keeps the vocabulary's words and the term's
   identifier beside it. No row adds a word.

Both tables key on the term's identifier and record the vocabulary's spelling,
so a renamed or reused identifier is caught by a check, never applied
silently. Both are GenomeCanvas's proposal and need review by a biologist.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

from forge.atlas.groups import TermTest
from forge.atlas.terms import Term

VERBATIM: Final = "verbatim"
CAPITALISED: Final = "capitalised"
REWORDED: Final = "reworded"
WORDINGS: Final = (VERBATIM, CAPITALISED, REWORDED)

_LOWER_FIRST_WORD: Final = re.compile(r"[a-z][a-z'/,-]*")


@dataclass(frozen=True, slots=True)
class BroadTerm:
    term: str  # The vocabulary's spelling.
    reason: str


_FEATURE: Final = (
    "a sequence feature shared by unrelated proteins: it says how a protein is built or "
    "where it is sent, not what it is"
)
_MODIFICATION: Final = (
    "a modification found on unrelated proteins of every kind: it says what happens to a "
    "protein, not what it does"
)
_WIDE: Final = "a compartment or binding carried by at least a fifth of all placed proteins"

BROAD_TERMS: Final[Mapping[str, BroadTerm]] = {
    "KW-0732": BroadTerm("Signal", _FEATURE),
    "KW-0735": BroadTerm("Signal-anchor", _FEATURE),
    "KW-0809": BroadTerm("Transit peptide", _FEATURE),
    "KW-0812": BroadTerm("Transmembrane", _FEATURE),
    "KW-1133": BroadTerm("Transmembrane helix", _FEATURE),
    "KW-0175": BroadTerm("Coiled coil", _FEATURE),
    "KW-0677": BroadTerm("Repeat", _FEATURE),
    "KW-0597": BroadTerm("Phosphoprotein", _MODIFICATION),
    "KW-0007": BroadTerm("Acetylation", _MODIFICATION),
    "KW-0325": BroadTerm("Glycoprotein", _MODIFICATION),
    "KW-1015": BroadTerm("Disulfide bond", _MODIFICATION),
    "KW-0832": BroadTerm("Ubl conjugation", _MODIFICATION),
    "KW-1017": BroadTerm("Isopeptide bond", _MODIFICATION),
    "KW-0488": BroadTerm(
        "Methylation",
        _MODIFICATION + "; easily misread as an enzyme that methylates other molecules",
    ),
    "KW-0472": BroadTerm("Membrane", _WIDE),
    "KW-0963": BroadTerm("Cytoplasm", _WIDE),
    "KW-0539": BroadTerm("Nucleus", _WIDE),
    "KW-1003": BroadTerm("Cell membrane", _WIDE),
    "KW-0479": BroadTerm("Metal-binding", _WIDE),
    "GO:0005634": BroadTerm("nucleus", _WIDE),
    "GO:0005737": BroadTerm("cytoplasm", _WIDE),
    "GO:0005886": BroadTerm("plasma membrane", _WIDE),
    "GO:0005829": BroadTerm("cytosol", _WIDE),
    "GO:0005654": BroadTerm(
        "nucleoplasm", "most of the nucleus, as broad as the nucleus itself for naming"
    ),
    "GO:0016020": BroadTerm("membrane", "GO's term for any membrane, as broad as Membrane"),
    "KW-0225": BroadTerm(
        "Disease variant",
        "says a variant of the protein is linked to a disease, not what the protein does",
    ),
    "GO:0070062": BroadTerm(
        "extracellular exosome",
        "found by surveys of vesicle contents, which catch proteins from every compartment",
    ),
    "GO:0042802": BroadTerm(
        "identical protein binding", "says only that a protein binds copies of itself"
    ),
}


@dataclass(frozen=True, slots=True)
class Rewording:
    term: str  # The vocabulary's spelling it shortens.
    wording: str
    reason: str


_TC: Final = "drops the Transporter Classification number, an identifier rather than words"
_ABBREVIATION: Final = "drops the abbreviation in brackets, which repeats the words before it"

REWORDINGS: Final[Mapping[str, Rewording]] = {
    "GO:0000981": Rewording(
        "DNA-binding transcription factor activity, RNA polymerase II-specific",
        "DNA-binding transcription factor activity",
        "drops the qualifier after the comma; the shorter phrase is GO's own name for the "
        "broader term GO:0003700",
    ),
    "family:ligand-gated ion channel (TC 1.A.9) family": Rewording(
        "ligand-gated ion channel (TC 1.A.9) family", "Ligand-gated ion channel family", _TC
    ),
    "family:calcium channel alpha-1 subunit (TC 1.A.1.11) family": Rewording(
        "calcium channel alpha-1 subunit (TC 1.A.1.11) family",
        "Calcium channel alpha-1 subunit family",
        _TC,
    ),
    "family:mitochondrial carrier (TC 2.A.29) family": Rewording(
        "mitochondrial carrier (TC 2.A.29) family", "Mitochondrial carrier family", _TC
    ),
    "family:short-chain dehydrogenases/reductases (SDR) family": Rewording(
        "short-chain dehydrogenases/reductases (SDR) family",
        "Short-chain dehydrogenases/reductases family",
        _ABBREVIATION,
    ),
    "family:nucleosome assembly protein (NAP) family": Rewording(
        "nucleosome assembly protein (NAP) family",
        "Nucleosome assembly protein family",
        _ABBREVIATION,
    ),
    "family:Fatty-acid binding protein (FABP) family": Rewording(
        "Fatty-acid binding protein (FABP) family",
        "Fatty-acid binding protein family",
        _ABBREVIATION,
    ),
    "family:tetraspanin (TM4SF) family": Rewording(
        "tetraspanin (TM4SF) family",
        "Tetraspanin family",
        "drops TM4SF in brackets, another name for the same family (transmembrane 4 superfamily)",
    ),
    "family:TRAFAC class myosin-kinesin ATPase superfamily": Rewording(
        "TRAFAC class myosin-kinesin ATPase superfamily",
        "Myosin-kinesin ATPase superfamily",
        "drops TRAFAC class, the name of the wider class of P-loop enzymes it is filed under",
    ),
}


@dataclass(frozen=True, slots=True)
class GroupName:
    text: str
    wording: str
    test: TermTest


def is_broad(term: Term) -> bool:
    return term.term_id in BROAD_TERMS


def shown_text(term: Term) -> tuple[str, str]:
    """The words a reader sees for a term, and which of WORDINGS they are."""
    rewording = REWORDINGS.get(term.term_id)
    if rewording is not None and rewording.term == term.name:
        return rewording.wording, REWORDED
    first_word = term.name.split(" ", 1)[0]
    if _LOWER_FIRST_WORD.fullmatch(first_word):
        return term.name[0].upper() + term.name[1:], CAPITALISED
    return term.name, VERBATIM


def name_key(text: str) -> str:
    """What two names must differ in to count as different: not case, hyphens or spacing."""
    return " ".join(text.casefold().replace("-", " ").split())


def describes_better(a: TermTest, b: TermTest) -> bool:
    """Whether a's group should hold a shared name rather than b's."""
    # Shares compared exactly: count_a / size_a against count_b / size_b.
    left, right = a.count * b.group_size, b.count * a.group_size
    if left != right:
        return left > right
    if a.p_value != b.p_value:
        return a.p_value < b.p_value
    return a.group < b.group


def name_groups(ranked: Mapping[int, Sequence[TermTest]]) -> dict[int, GroupName]:
    """Each group's name by the rules in the module docstring; unnamed groups are absent.

    `ranked` holds each group's terms that can label it, best first, as
    forge.atlas.groups.ranked_significant returns them.
    """
    wanted = {g: [t for t in tests if not is_broad(t.term)] for g, tests in ranked.items()}
    asked = dict.fromkeys(wanted, 0)
    held: dict[str, TermTest] = {}
    waiting = sorted(wanted, reverse=True)
    while waiting:
        group = waiting.pop()
        choices = wanted[group]
        while asked[group] < len(choices):
            test = choices[asked[group]]
            asked[group] += 1
            key = name_key(shown_text(test.term)[0])
            holder = held.get(key)
            if holder is None or describes_better(test, holder):
                held[key] = test
                if holder is not None:
                    waiting.append(holder.group)
                break
    names = {}
    for test in held.values():
        text, wording = shown_text(test.term)
        names[test.group] = GroupName(text, wording, test)
    return dict(sorted(names.items()))


def unstable(ranked: Mapping[int, Sequence[TermTest]], names: Mapping[int, GroupName]) -> list[str]:
    """Every way `names` breaks the rules, independently of how name_groups found them.

    Empty when each name is one of its group's labelling terms, none is broad,
    no two share a name, and no group would rather hold a name another group
    holds with a smaller share of members (or that no group holds).
    """
    problems: list[str] = []
    holders: dict[str, GroupName] = {}
    for group, name in sorted(names.items()):
        if name.test.group != group or name.test not in ranked.get(group, ()):
            problems.append(f"group {group}: {name.text!r} is not one of its labelling terms")
        if is_broad(name.test.term):
            problems.append(f"group {group}: {name.text!r} is a broad term")
        if (name.text, name.wording) != shown_text(name.test.term):
            problems.append(f"group {group}: {name.text!r} is not the term's shown text")
        key = name_key(name.text)
        if key in holders:
            problems.append(f"groups {holders[key].test.group} and {group} share {name.text!r}")
        holders[key] = name
    for group, tests in sorted(ranked.items()):
        own = names.get(group)
        for test in tests:
            if own is not None and test == own.test:
                break
            if is_broad(test.term):
                continue
            holder = holders.get(name_key(shown_text(test.term)[0]))
            if holder is None or describes_better(test, holder.test):
                problems.append(
                    f"group {group} would rather be {shown_text(test.term)[0]!r}"
                    + (f" than group {holder.test.group}" if holder else ", which no group is")
                )
    return problems
