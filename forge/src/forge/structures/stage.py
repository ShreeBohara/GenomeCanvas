"""Join verified source models to the edition's reviewed canonical sequences."""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping

from forge.pipeline import sql
from forge.pipeline.arrow import build_table
from forge.pipeline.stage import Check, CheckContext, CheckOutcome, Stage, StageInputs, StageOutput
from forge.structures.compare import assemble_sequence, differences
from forge.structures.inputs import SourceModel, read_archive, read_snapshot
from forge.structures.records import measure
from forge.structures.tables import BACKBONES, COVERAGE, MODELS, RESIDUES

ARCHIVE_ID = "alphafold_human_structures"
SUPPLEMENT_ID = "alphafold_v6_supplement"

type Row = dict[str, object]


def _reason(linked: bool) -> tuple[str, str]:
    if linked:
        return "linked_model_unavailable", (
            "UniProt links to AlphaFold DB. This edition has no verified model for this protein."
        )
    return "no_model_or_link", (
        "No model for this protein appears in the AlphaFold DB archive or its UniProt links."
    )


def _note(
    match: bool, single: bool, whole_match: bool, source_length: int, current_length: int
) -> str:
    if match and whole_match:
        return (
            "The model sequence matches the current UniProt sequence."
            if single
            else ("These residues match the same positions in the current UniProt sequence.")
        )
    if match:
        return (
            "These residues match the current UniProt sequence at these positions. "
            "The source protein differs elsewhere."
        )
    return (
        "This model uses an older sequence."
        if single
        else "This fragment differs from the current UniProt sequence at these positions."
    ) + (
        f" The source protein has {source_length:,} residues "
        f"and the current protein has {current_length:,}."
    )


def join(
    sequences: Mapping[str, str],
    linked: set[str],
    archive: Iterable[SourceModel],
    supplement: Iterable[SourceModel],
) -> StageOutput:
    # Keep fixed-width source arrays, never atom text or per-atom Python objects.
    # Drop each protein's source arrays as soon as its sorted records are made.
    groups: dict[str, list[SourceModel]] = defaultdict(list)
    origins: dict[str, str] = {}
    for origin, models in (("archive", archive), ("supplement", supplement)):
        for model in models:
            if model.accession in sequences:
                if origins.setdefault(model.accession, origin) != origin:
                    raise ValueError(
                        f"{model.accession}: duplicate archive and supplement prediction"
                    )
                groups[model.accession].append(model)
    rows: dict[str, list[Row]] = {
        schema.name: [] for schema in (COVERAGE, MODELS, RESIDUES, BACKBONES)
    }
    for accession, current in sorted(sequences.items()):
        pieces = sorted(groups.pop(accession, []), key=lambda m: m.fragment)
        single = len(pieces) == 1
        status = ("single" if single else "fragments") if pieces else "missing"
        reason, sentence = (None, None) if pieces else _reason(accession in linked)
        source = assemble_sequence(pieces) if pieces else None
        whole_match = source == current if source is not None else None
        source_edits = differences(source, current) if source is not None else None
        rows[COVERAGE.name].append(
            {
                "accession": accession,
                "status": status,
                "uniprot_link": accession in linked,
                "model_count": len(pieces),
                "reason_code": reason,
                "reason": sentence,
                "source_length": len(source) if source is not None else None,
                "current_length": len(current),
                "whole_sequence_match": whole_match,
                "differences": source_edits,
            }
        )
        if source is None:
            continue
        for piece in pieces:
            start, end = piece.align_begin, piece.align_end
            window = current if single else current[start - 1 : end]
            current_offset = 0 if single else min(start - 1, len(current))
            match = piece.sequence == window
            stats, record = measure(piece)
            key: Row = {"accession": accession, "fragment": piece.fragment}
            rows[MODELS.name].append(
                {
                    **key,
                    **stats,
                    "start": start,
                    "end": end,
                    "origin": origins[accession],
                    "current_start": current_offset + 1 if window else None,
                    "current_end": current_offset + len(window) if window else None,
                    "sequence": piece.sequence,
                    "source_crc64": piece.sequence_crc64,
                    "sequence_version_date": piece.sequence_version_date,
                    "sequence_match": match,
                    "sequence_note": _note(
                        match, single, bool(whole_match), len(source), len(current)
                    ),
                    "differences": source_edits
                    if single
                    else differences(piece.sequence, window, start - 1, current_offset),
                }
            )
            rows[RESIDUES.name].append(
                {
                    **key,
                    "start": start,
                    "plddt_centi": piece.plddt_centi,
                    "secondary": piece.secondary,
                }
            )
            rows[BACKBONES.name].append({**key, "record": record})
    tables = {}
    for schema in (COVERAGE, MODELS, RESIDUES, BACKBONES):
        schema_rows = rows.pop(schema.name)
        tables[schema.name] = build_table(
            schema,
            {name: [row[name] for row in schema_rows] for name in schema.column_names},
            sort=False,
        )
    return StageOutput(
        tables,
        {
            "status_counts": dict(Counter(tables[COVERAGE.name].column("status"))),
            "origin_counts": dict(Counter(origins.values())),
            "linked_missing_from_archive": len(linked - origins.keys())
            + sum(
                accession in linked and origin == "supplement"
                for accession, origin in origins.items()
            ),
            "models": tables[MODELS.name].num_rows,
        },
    )


def _run(inputs: StageInputs) -> StageOutput:
    sequences = {
        str(a): str(s)
        for a, s in sql.rows({"s": inputs.table("sequences")}, "select accession, sequence from s")
    }
    linked = {
        str(r[0])
        for r in sql.rows(
            {"r": inputs.table("cross_references")},
            "select distinct accession from r where database='AlphaFoldDB'",
        )
    }
    selection = set(sequences) if inputs.profile == "sample" else None
    archive_path = inputs.artifact(ARCHIVE_ID)
    archive = (
        read_snapshot(archive_path, expected_accessions=selection)
        if inputs.profile == "sample"
        else read_archive(archive_path)
    )
    return join(
        sequences,
        linked,
        archive,
        read_snapshot(inputs.derived_path(SUPPLEMENT_ID), expected_accessions=selection),
    )


def _coverage(context: CheckContext) -> CheckOutcome:
    count = sql.count(
        {
            "c": context.table(COVERAGE.name),
            "s": context.table("sequences"),
            "m": context.table(MODELS.name),
        },
        """
        with counts as (select accession, count(*) n from m group by accession)
        select count(*) from s full join c using (accession) full join counts using (accession)
        where c.accession is null or s.accession is null or c.current_length != s.length
        or c.model_count != coalesce(n,0) or c.status !=
        case when n is null then 'missing' when n=1 then 'single' else 'fragments' end
        or (n is null) != (c.reason is not null)
    """,
    )
    return CheckOutcome(count == 0, f"{count} inconsistent coverage rows")


def _model_evidence(context: CheckContext) -> CheckOutcome:
    count = sql.count(
        {
            "m": context.table(MODELS.name),
            "r": context.table(RESIDUES.name),
            "b": context.table(BACKBONES.name),
        },
        """
        select count(*) from m full join r using (accession, fragment)
        full join b using (accession, fragment)
        where m.accession is null or r.accession is null or b.accession is null
        or m.start != r.start or m.end-m.start+1 != len(r.plddt_centi)
        or len(r.secondary) != len(r.plddt_centi)
        or octet_length(b.record) != 14*len(r.plddt_centi) or sha256(b.record) != m.sha256
        or list_min(r.plddt_centi) < 0 or list_max(r.plddt_centi) > 10000
        or list_sum(r.plddt_centi)/(100*len(r.plddt_centi)) != m.mean_plddt
        or abs(list_sum(r.plddt_centi) - m.source_plddt_centi*len(r.plddt_centi))
           > len(r.plddt_centi)
        or m.confidence_counts != [
           len(list_filter(r.plddt_centi, lambda x: x > 9000)),
           len(list_filter(r.plddt_centi, lambda x: x between 7000 and 9000)),
           len(list_filter(r.plddt_centi, lambda x: x between 5000 and 6999)),
           len(list_filter(r.plddt_centi, lambda x: x < 5000))]
        or m.secondary_counts != [
           len(r.secondary)-len(replace(r.secondary,'H','')),
           len(r.secondary)-len(replace(r.secondary,'E','')),
           len(r.secondary)-len(replace(r.secondary,'C',''))]
        """,
    )
    return CheckOutcome(count == 0, f"{count} inconsistent models, residue arrays or records")


STRUCTURES_STAGE = Stage(
    name="structures",
    version=1,
    sources=("alphafold-db", "uniprot"),
    artifacts=(ARCHIVE_ID,),
    derived=(SUPPLEMENT_ID,),
    inputs=("sequences", "cross_references"),
    outputs=(COVERAGE, MODELS, RESIDUES, BACKBONES),
    run=_run,
    checks=(
        Check(
            "structure_coverage: every reviewed sequence has one decision",
            COVERAGE.name,
            "A prediction or an explained absence for every reviewed accession.",
            "error",
            _coverage,
        ),
        Check(
            "structure_models: confidence, secondary structure and packed records agree",
            MODELS.name,
            "Every stored model summary and byte range corresponds to its residue evidence.",
            "error",
            _model_evidence,
        ),
    ),
)
