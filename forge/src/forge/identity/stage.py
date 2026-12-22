"""The HGNC, crosswalk and other-names stages, and the checks that guard their tables."""

from __future__ import annotations

from typing import Final

from forge.identity.crosswalk import CROSSWALK, build_crosswalk
from forge.identity.hgnc import ARTIFACT, HGNC_GENES, read_hgnc
from forge.identity.other_names import OTHER_NAMES, build_other_names
from forge.pipeline import sql
from forge.pipeline.stage import (
    Check,
    CheckContext,
    CheckOutcome,
    Stage,
    StageInputs,
    StageOutput,
    failing,
    passing,
)


def _run_hgnc(inputs: StageInputs) -> StageOutput:
    return StageOutput(tables={HGNC_GENES.name: read_hgnc(inputs.artifact(ARTIFACT))})


def _run_crosswalk(inputs: StageInputs) -> StageOutput:
    table, report = build_crosswalk(
        inputs.table("proteins"), inputs.table("cross_references"), inputs.table("hgnc_genes")
    )
    return StageOutput(tables={CROSSWALK.name: table}, report=report)


def _run_other_names(inputs: StageInputs) -> StageOutput:
    table, report = build_other_names(
        inputs.table("proteins"),
        inputs.table("gene_names"),
        inputs.table("part_names"),
        inputs.table("crosswalk"),
        inputs.table("hgnc_genes"),
    )
    return StageOutput(tables={OTHER_NAMES.name: table}, report=report)


def _hgnc_ids(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"hgnc_genes": context.table("hgnc_genes")},
        "select hgnc_id from hgnc_genes where not regexp_full_match(hgnc_id, 'HGNC:[0-9]+') "
        "or symbol = '' union all "
        "select hgnc_id from hgnc_genes group by hgnc_id having count(*) > 1 order by 1 limit 5",
    )
    if found:
        return failing("malformed, blank or repeated HGNC genes", [r[0] for r in found])
    return passing(f"{context.table('hgnc_genes').num_rows} genes, ids unique and well formed")


def _hgnc_ensembl(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"hgnc_genes": context.table("hgnc_genes")},
        "select hgnc_id || ' ' || ensembl_gene_id from hgnc_genes where ensembl_gene_id is not "
        "null "
        "and not regexp_full_match(ensembl_gene_id, 'ENSG[0-9]{11}') order by 1 limit 5",
    )
    if found:
        return failing("malformed Ensembl gene ids in HGNC", [r[0] for r in found])
    return passing("every Ensembl gene id in HGNC is well formed")


def _one_row_per_protein(context: CheckContext) -> CheckOutcome:
    tables = {"proteins": context.table("proteins"), "crosswalk": context.table("crosswalk")}
    found = sql.rows(
        tables,
        "select coalesce(p.accession, c.accession) from proteins p full join crosswalk c using "
        "(accession) "
        "where p.accession is null or c.accession is null order by 1 limit 5",
    )
    if found:
        return failing("crosswalk and proteins do not pair up", [r[0] for r in found])
    return passing("one crosswalk row for every protein")


def _status_consistent(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"crosswalk": context.table("crosswalk")},
        """
        select accession from crosswalk where not (
          (hgnc_status = 'unique' and hgnc_id is not null and len(hgnc_candidates) = 1
             and hgnc_candidates[1] = hgnc_id and approved_symbol is not null)
          or (hgnc_status = 'ambiguous' and hgnc_id is null and len(hgnc_candidates) > 1)
          or (hgnc_status = 'missing' and hgnc_id is null and len(hgnc_candidates) = 0))
        or not (
          (ensembl_status = 'unique' and ensembl_gene_id is not null
             and list_contains(ensembl_candidates, ensembl_gene_id))
          or (ensembl_status = 'ambiguous' and ensembl_gene_id is null
              and len(ensembl_candidates) > 1)
          or (ensembl_status = 'missing' and ensembl_gene_id is null
              and len(ensembl_candidates) = 0))
        or hgnc_reason = '' or ensembl_reason = ''
        order by 1 limit 5
        """,
    )
    if found:
        return failing("statuses that contradict their identifiers", [r[0] for r in found])
    return passing("every status agrees with its identifiers and has a reason")


def _approved_symbol(context: CheckContext) -> CheckOutcome:
    tables = {"crosswalk": context.table("crosswalk"), "hgnc_genes": context.table("hgnc_genes")}
    found = sql.rows(
        tables,
        "select c.accession from crosswalk c left join hgnc_genes h using (hgnc_id) "
        "where c.hgnc_id is not null and (h.symbol is null or h.symbol <> c.approved_symbol) "
        "order by 1 limit 5",
    )
    if found:
        return failing("approved symbols that are not HGNC's", [r[0] for r in found])
    return passing("every approved symbol is HGNC's symbol for the chosen gene")


def _ensembl_format(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"crosswalk": context.table("crosswalk")},
        "select accession || ' ' || e from crosswalk, unnest(ensembl_candidates) as t(e) "
        "where not regexp_full_match(e, 'ENSG[0-9]{11}') order by 1 limit 5",
    )
    if found:
        return failing("Ensembl gene ids that are not unversioned ENSG ids", [r[0] for r in found])
    return passing("every Ensembl gene id is an unversioned ENSG id")


def _other_names_are_recorded(context: CheckContext) -> CheckOutcome:
    """Pair every name with the records again, in SQL, in both directions."""
    names = ("proteins", "gene_names", "part_names", "crosswalk", "hgnc_genes", "other_names")
    found = sql.rows(
        {name: context.table(name) for name in names},
        """
        with linked as (
            select c.accession, h.* from crosswalk c join hgnc_genes h
            on h.hgnc_id = c.hgnc_id
               or (list_contains(c.hgnc_candidates, h.hgnc_id)
                   and list_contains(h.uniprot_ids, c.accession))
        ), recorded as (
            select accession, 'uniprot_gene' as source, name from gene_names
            union all select accession, 'uniprot_protein', unnest(alternative_names) from proteins
            union all select accession, 'hgnc_symbol', symbol from linked
            union all select accession, 'hgnc_alias', unnest(alias_symbols) from linked
            union all select accession, 'hgnc_previous', unnest(previous_symbols) from linked
            union all select accession,
                case part when 'cut product' then 'uniprot_cut_product'
                          when 'included domain' then 'uniprot_included_domain' end,
                name from part_names
        ), expected as (
            select distinct r.accession, r.source, lower(r.name) as name
            from recorded r join proteins p using (accession)
            where lower(r.name) is distinct from lower(p.gene_symbol)
              and lower(r.name) is distinct from lower(p.protein_name)
        ), written as (
            select accession, unnest(given_by) as source, lower(name) as name from other_names
        ), differences as (
            (select *, 'missing' as problem from (from expected except from written))
            union all
            (select *, 'not recorded' as problem from (from written except from expected))
        )
        select accession || ' ' || name || ' (' || source || '): ' || problem
        from differences order by 1 limit 5
        """,
    )
    if found:
        return failing("other names that differ from the pinned records", [r[0] for r in found])
    return passing(
        f"{context.table('other_names').num_rows} names, each in the records it is credited to, "
        "and none of those records' names left out"
    )


def _other_names_are_usable(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"n": context.table("other_names")},
        "select accession || ' ' || name from n where name <> trim(name) or name = '' or "
        "len(given_by) = 0 or len(list_distinct(given_by)) <> len(given_by) union all "
        "select accession || ' ' || lower(name) from n group by accession, lower(name) "
        "having count(*) > 1 order by 1 limit 5",
    )
    if found:
        return failing("blank, repeated or unattributed names", [r[0] for r in found])
    return passing("every name is written once for its protein and has a source")


HGNC_STAGE: Final = Stage(
    name="hgnc",
    version=1,
    sources=("hgnc",),
    artifacts=(ARTIFACT,),
    inputs=(),
    outputs=(HGNC_GENES,),
    run=_run_hgnc,
    checks=(
        Check(
            "hgnc_genes: ids are unique and well formed",
            "hgnc_genes",
            "Two HGNC rows for one gene, which would make every protein of that gene ambiguous.",
            "error",
            _hgnc_ids,
        ),
        Check(
            "hgnc_genes: Ensembl gene ids are well formed",
            "hgnc_genes",
            "A misread Ensembl id joining a protein to the wrong gene.",
            "error",
            _hgnc_ensembl,
        ),
    ),
)

CROSSWALK_STAGE: Final = Stage(
    name="crosswalk",
    version=1,
    sources=("uniprot", "hgnc"),
    artifacts=(),
    inputs=("proteins", "cross_references", "hgnc_genes"),
    outputs=(CROSSWALK,),
    run=_run_crosswalk,
    checks=(
        Check(
            "crosswalk: one row for every protein",
            "crosswalk",
            "A protein left out of the crosswalk, so later sources cannot join to it.",
            "error",
            _one_row_per_protein,
        ),
        Check(
            "crosswalk: statuses agree with their identifiers",
            "crosswalk",
            "A mapping marked unique with no identifier, or ambiguous with one chosen anyway.",
            "error",
            _status_consistent,
        ),
        Check(
            "crosswalk: approved symbols are HGNC's",
            "crosswalk",
            "A symbol shown as approved that HGNC does not approve for that gene.",
            "error",
            _approved_symbol,
        ),
        Check(
            "crosswalk: Ensembl gene ids are unversioned ENSG ids",
            "crosswalk",
            "Version suffixes or transcript ids leaking into gene joins in later steps.",
            "error",
            _ensembl_format,
        ),
    ),
)

OTHER_NAMES_STAGE: Final = Stage(
    name="other_names",
    version=1,
    sources=("uniprot", "hgnc"),
    artifacts=(),
    inputs=("proteins", "gene_names", "part_names", "crosswalk", "hgnc_genes"),
    outputs=(OTHER_NAMES,),
    run=_run_other_names,
    checks=(
        Check(
            "other_names: every name is in the record it is credited to",
            "other_names",
            "A name given to the wrong protein or the wrong source, or a recorded name lost.",
            "error",
            _other_names_are_recorded,
        ),
        Check(
            "other_names: names are written once and have a source",
            "other_names",
            "A blank or doubled name, which would count twice when search ranks a shared name.",
            "error",
            _other_names_are_usable,
        ),
    ),
)
