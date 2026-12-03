"""Verify the complete source sequence before comparing its windows to this edition."""

from __future__ import annotations

import json
from collections.abc import Sequence
from difflib import SequenceMatcher

from forge.structures.inputs import SourceModel
from forge.uniprot.crc64 import crc64


def assemble_sequence(models: Sequence[SourceModel]) -> str:
    first = models[0]
    sequence = ""
    for i, model in enumerate(models):
        start = model.align_begin - 1
        if (
            model.accession != first.accession
            or model.fragment != i + 1
            or model.sequence_crc64 != first.sequence_crc64
            or model.sequence_version_date != first.sequence_version_date
            or not model.sequence
            or model.align_end != start + len(model.sequence)
        ):
            raise ValueError(f"{first.accession}: inconsistent fragment identity or window")
        if start != 200 * i or model.align_end <= len(sequence):
            raise ValueError(f"{first.accession}: missing or inconsistent fragment coverage")
        if len(models) > 1 and (
            len(model.sequence) > 1400 or (i < len(models) - 1 and len(model.sequence) != 1400)
        ):
            raise ValueError(f"{first.accession}: inconsistent fragment length")
        overlap = len(sequence) - start
        if overlap < 0 or sequence[start:] != model.sequence[:overlap]:
            raise ValueError(f"{first.accession}: inconsistent sequence overlap")
        sequence += model.sequence[overlap:]
    if crc64(sequence) != first.sequence_crc64:
        raise ValueError(f"{first.accession}: assembled source sequence failed its full CRC64")
    return sequence


def differences(source: str, current: str, start: int = 0, current_start: int | None = None) -> str:
    """One reproducible description; repetitive regions can have equivalent edit placements."""
    if source == current:
        return "[]"
    current_offset = start if current_start is None else current_start
    left = 0
    while left < min(len(source), len(current)) and source[left] == current[left]:
        left += 1
    a, b = len(source), len(current)
    while min(a, b) > left and source[a - 1] == current[b - 1]:
        a -= 1
        b -= 1
    matcher = SequenceMatcher(None, source[left:a], current[left:b], autojunk=False)
    edits = []
    for tag, a1, a2, b1, b2 in matcher.get_opcodes():
        if tag == "equal":
            continue
        before = source[left + a1 : left + a2]
        after = current[left + b1 : left + b2]
        kind = {"insert": "insertion", "delete": "deletion", "replace": "replacement"}[tag]
        if tag == "replace" and len(before) == len(after):
            kind = "substitution"
        edits.append(
            {
                "type": kind,
                "source_offset": start + left + a1,
                "source": before,
                "current_offset": current_offset + left + b1,
                "current": after,
            }
        )
    return json.dumps(edits, separators=(",", ":"), sort_keys=True)
