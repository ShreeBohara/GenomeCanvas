"""The single-chain ModelCIF subset written by AlphaFold DB v6.

Read named columns. The fixed-point values in the file are exact. Only local
pLDDT and C-alpha coordinates survive the reduction, so verify their row
identities against each other and the declared source window before returning.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date

import numpy as np
import numpy.typing as npt

from .archive import MemberName

MONOMERS = dict(
    zip(
        [
            "ALA",
            "ARG",
            "ASN",
            "ASP",
            "CYS",
            "GLN",
            "GLU",
            "GLY",
            "HIS",
            "ILE",
            "LEU",
            "LYS",
            "MET",
            "PHE",
            "PRO",
            "SER",
            "THR",
            "TRP",
            "TYR",
            "VAL",
            "SEC",
            "UNK",
        ],
        "ARNDCQEGHILKMFPSTWYVUX",
        strict=True,
    )
)
STATES = {
    "HELX_RH_AL_P": "H",
    "HELX_RH_3T_P": "H",
    "HELX_RH_PI_P": "H",
    "STRN": "E",
    "HELX_LH_PP_P": "C",
    "TURN_TY1_P": "C",
    "BEND": "C",
}


@dataclass(frozen=True, slots=True)
class SourceModel:
    accession: str
    fragment: int
    align_begin: int
    align_end: int
    sequence: str
    sequence_crc64: str
    sequence_version_date: str
    global_plddt_centi: int
    ca_milli: npt.NDArray[np.int32]
    plddt_centi: npt.NDArray[np.int32]
    secondary: str


def _number(token: str, places: int) -> int:
    whole, dot, frac = token.partition(".")
    if not whole.removeprefix("-").isdigit() or (dot and not frac.isdigit()) or len(frac) > places:
        raise ValueError(f"invalid fixed point value {token!r}")
    return int(whole + frac.ljust(places, "0"))


@dataclass
class Category:
    fields: dict[str, str]
    columns: list[str]
    rows: list[str]

    def values(self, names: str) -> Iterator[list[str]]:
        keys = names.split()
        if self.fields:
            yield [self.fields[key] for key in keys]
            return
        indices = [self.columns.index(key) for key in keys]
        for line in self.rows:
            row = line.split()
            if len(row) != len(self.columns):
                raise ValueError("wrong number of ModelCIF columns")
            yield [row[k] for k in indices]


def _categories(text: str, name: MemberName) -> dict[str, Category]:
    blocks = text.split("\n#")
    if blocks[0].strip() != "data_" + name.entry_id or "\ndata_" in text:
        raise ValueError(f"data block does not match {name.entry_id}")
    wanted = {
        "_entry",
        "_entity_poly",
        "_ma_target_ref_db_details",
        "_ma_qa_metric",
        "_ma_qa_metric_global",
        "_ma_qa_metric_local",
        "_struct_conf",
        "_atom_site",
    }
    categories = {}
    for block in blocks[1:]:
        prefix = block.lstrip()
        loop = prefix.startswith("loop_\n")
        start = 6 if loop else 0
        category = prefix[start : prefix.find(".", start, start + 64)]
        if category not in wanted:
            continue
        if category in categories:
            raise ValueError(f"duplicate category {category}")
        lines = prefix[start:].splitlines()
        if loop:
            columns = []
            i = 0
            while i < len(lines) and lines[i].startswith(category + "."):
                columns.append(lines[i].split(".", 1)[1].strip())
                i += 1
            if len(set(columns)) != len(columns):
                raise ValueError(f"duplicate column in {category}")
            rows = lines[i:]
            if category == "_atom_site":
                rows = [r for r in rows if " CA " in r]
            categories[category] = Category({}, columns, rows)
        else:
            fields = {}
            i = 0
            while i < len(lines):
                parts = lines[i].split(maxsplit=1)
                key = parts[0].removeprefix(category + ".")
                if key in fields or key == parts[0]:
                    raise ValueError(f"duplicate or invalid key {key}")
                i += 1
                if len(parts) == 2:
                    value = parts[1].strip().strip('"')
                elif lines[i].startswith(";"):
                    first = i
                    i += 1
                    while i < len(lines) and lines[i].rstrip() != ";":
                        i += 1
                    if i == len(lines):
                        raise ValueError(f"unterminated {key}")
                    value = "".join(lines[first:i])[1:]
                    i += 1
                else:
                    value = lines[i].strip()
                    i += 1
                fields[key] = value
            categories[category] = Category(fields, [], [])
    return categories


def parse_model(text: str, name: MemberName) -> SourceModel:
    c = _categories(text, name)
    ref = c["_ma_target_ref_db_details"].fields
    seq = c["_entity_poly"].fields["pdbx_seq_one_letter_code_can"]
    n = len(seq)
    begin, end = int(ref["seq_db_align_begin"]), int(ref["seq_db_align_end"])
    crc = ref["seq_db_sequence_checksum"]
    version = ref["seq_db_sequence_version_date"]
    if (
        name.version != 6
        or c["_entry"].fields["id"] != name.entry_id
        or ref["db_accession"] != name.accession
        or ref["db_name"] != "UNP"
        or ref["ncbi_taxonomy_id"] != "9606"
        or not 0 < n <= 2700
        or end - begin + 1 != n
        or begin < 1
        or not re.fullmatch("[A-F0-9]{16}", crc)
        or date.fromisoformat(version).isoformat() != version
    ):
        raise ValueError(f"{name.entry_id}: invalid source identity, sequence bounds or metadata")
    metrics = list(c["_ma_qa_metric"].values("id mode name type"))
    if sorted(metrics) != [["1", "global", "pLDDT", "pLDDT"], ["2", "local", "pLDDT", "pLDDT"]]:
        raise ValueError(f"{name.entry_id}: unknown confidence definition")
    global_row = c["_ma_qa_metric_global"].fields
    if global_row["model_id"] != "1" or global_row["metric_id"] != "1":
        raise ValueError("incorrect global metric")
    mean = _number(global_row["metric_value"], 2)
    scores = []
    local = c["_ma_qa_metric_local"].values(
        "label_asym_id label_comp_id label_seq_id metric_id metric_value model_id"
    )
    for j, (chain, comp, position, metric, confidence, model) in enumerate(local, 1):
        if (
            chain != "A"
            or int(position) != j
            or j > n
            or MONOMERS[comp] != seq[j - 1]
            or metric != "2"
            or model != "1"
        ):
            raise ValueError(f"{name.entry_id}: confidence residue {j} misidentified")
        scores.append(_number(confidence, 2))
    if len(scores) != n or min(scores) < 0 or max(scores) > 10000 or not 0 <= mean <= 10000:
        raise ValueError(f"{name.entry_id}: incomplete or invalid confidence")
    # The global score and the individual scores were independently printed to
    # two decimal places, giving at most one hundredth total rounding error.
    if abs(mean * n - sum(scores)) > n:
        raise ValueError(f"{name.entry_id}: stated mean {mean} inconsistent with {sum(scores) / n}")
    coords: list[tuple[int, int, int]] = []
    atom_keys = (
        "group_PDB type_symbol label_atom_id label_alt_id label_comp_id label_asym_id "
        "label_seq_id Cartn_x Cartn_y Cartn_z B_iso_or_equiv pdbx_PDB_model_num "
        "pdbx_sifts_xref_db_acc pdbx_sifts_xref_db_name pdbx_sifts_xref_db_num "
        "pdbx_sifts_xref_db_res"
    )
    for row in c["_atom_site"].values(atom_keys):
        group, element, atom, alt, comp, chain, pos, x, y, z, b, model, acc, db, source_pos, res = (
            row
        )
        if atom != "CA":
            continue
        j = len(coords)
        if (
            j >= n
            or group != "ATOM"
            or element != "C"
            or alt != "."
            or chain != "A"
            or model != "1"
            or int(pos) != j + 1
            or MONOMERS[comp] != seq[j]
            or acc != name.accession
            or db != "UNP"
            or int(source_pos) != begin + j
            or res != seq[j]
            or _number(b, 2) != scores[j]
        ):
            raise ValueError(f"{name.entry_id}: inconsistent C-alpha residue {j + 1}: {row}")
        xyz = (_number(x, 3), _number(y, 3), _number(z, 3))
        coords.append(xyz)
    if len(coords) != n:
        raise ValueError(f"{name.entry_id}: missing C-alpha atoms")
    ss = ["C"] * n
    if "_struct_conf" in c:
        last = 0
        for typ, chain1, first, comp1, chain2, stop, comp2 in c["_struct_conf"].values(
            "conf_type_id beg_label_asym_id beg_label_seq_id beg_label_comp_id "
            "end_label_asym_id end_label_seq_id end_label_comp_id"
        ):
            a, b_int = int(first), int(stop)
            if (
                not last < a <= b_int <= n
                or chain1 != "A"
                or chain2 != "A"
                or MONOMERS[comp1] != seq[a - 1]
                or MONOMERS[comp2] != seq[b_int - 1]
            ):
                raise ValueError(f"{name.entry_id}: invalid secondary structure {first}-{stop}")
            ss[a - 1 : b_int] = [STATES[typ]] * (b_int - a + 1)
            last = b_int
    return SourceModel(
        name.accession,
        name.fragment,
        begin,
        end,
        seq,
        crc,
        version,
        mean,
        np.array(coords, dtype=np.int32),
        np.array(scores, dtype=np.int32),
        "".join(ss),
    )
