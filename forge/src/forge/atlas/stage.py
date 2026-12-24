"""The similarity map's stages: embeddings, keyword list, colour classes, positions, groups."""

from __future__ import annotations

import hashlib
from collections import Counter
from typing import Final

from forge.atlas import classes, embeddings, families
from forge.atlas.groups import TermTest, ranked_significant, term_tests
from forge.atlas.keyword_list import ARTIFACT as KEYWORD_ARTIFACT
from forge.atlas.keyword_list import KEYWORD_LIST, keyword_table, read_keyword_list
from forge.atlas.names import BROAD_TERMS, REWORDINGS, WORDINGS, GroupName, name_groups, unstable
from forge.atlas.places import GRID, MAJORITY, NEAREST, name_places
from forge.atlas.projection import COMPONENTS, compact_vectors, read_projection
from forge.atlas.projection import DERIVED_ID as PROJECTION_ID
from forge.atlas.tables import (
    COLOUR_CLASSES,
    COMPACT_VECTORS,
    EMBEDDING_COVERAGE,
    GROUP_TERMS,
    GROUPS,
    MAP_POSITIONS,
    PINNED_MAP,
)
from forge.atlas.terms import FAMILY, Term, protein_terms
from forge.pipeline import sql
from forge.pipeline.arrow import Table, build_table, read_parquet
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

MAP_ID: Final = "similarity_map"


def vectors_digest(table: Table) -> str:
    """SHA-256 over every compact vector in row order: what the recall was measured on."""
    digest = hashlib.sha256()
    for vector in table.column("vector"):
        assert isinstance(vector, bytes)  # noqa: S101 -- the schema declares binary
        digest.update(vector)
    return digest.hexdigest()


# --- embeddings -------------------------------------------------------------


def _run_embeddings(inputs: StageInputs) -> StageOutput:
    proteins = sql.rows(
        {"proteins": inputs.table("proteins")},
        "select accession, length, gene_symbol from proteins order by accession",
    )
    rows = [(str(a), int(str(n)), None if g is None else str(g)) for a, n, g in proteins]
    path = inputs.artifact(embeddings.EMBEDDINGS_ARTIFACT)
    vectors = embeddings.read_embeddings(path, [r[0] for r in rows])
    gene_set = embeddings.read_proteome_accessions(inputs.artifact(embeddings.PROTEOME_ARTIFACT))
    covered = embeddings.coverage(rows, vectors, gene_set)
    coverage_table = build_table(
        EMBEDDING_COVERAGE,
        {
            "accession": [c.accession for c in covered],
            "embedded": [c.embedded for c in covered],
            "vector_sha256": [c.vector_sha256 for c in covered],
            "reason_code": [c.reason_code for c in covered],
            "reason": [c.reason for c in covered],
            "same_gene_embedded": [list(c.same_gene_embedded) for c in covered],
        },
    )
    embedded = sorted(vectors)
    matrix = read_projection(inputs.derived_path(PROJECTION_ID))
    compact = compact_vectors(embeddings.exact_integers([vectors[a] for a in embedded]), matrix)
    vector_table = build_table(
        COMPACT_VECTORS,
        {"accession": embedded, "vector": [row.tobytes() for row in compact]},
    )
    reasons: dict[str, int] = {}
    for c in covered:
        if c.reason_code is not None:
            reasons[c.reason_code] = reasons.get(c.reason_code, 0) + 1
    report = {
        "proteins": len(rows),
        "embedded": len(embedded),
        "not_embedded": dict(sorted(reasons.items())),
        "vectors_in_file": embeddings.count_embeddings(path),
        "vectors_not_reviewed_human": embeddings.count_embeddings(path) - len(embedded),
        "not_embedded_accessions": sorted(c.accession for c in covered if not c.embedded),
    }
    return StageOutput(
        tables={EMBEDDING_COVERAGE.name: coverage_table, COMPACT_VECTORS.name: vector_table},
        report=report,
    )


def _coverage_pairs(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"proteins": context.table("proteins"), "c": context.table("embedding_coverage")},
        "select coalesce(p.accession, c.accession) from proteins p full join c using (accession) "
        "where p.accession is null or c.accession is null order by 1 limit 5",
    )
    if found:
        return failing("coverage and proteins do not pair up", [r[0] for r in found])
    return passing("one coverage row for every protein")


def _every_gap_has_a_reason(context: CheckContext) -> CheckOutcome:
    tables = {"c": context.table("embedding_coverage")}
    bad = sql.rows(
        tables,
        "select accession from c where embedded <> (vector_sha256 is not null) "
        "or embedded = (reason_code is not null) or (reason_code is null) <> (reason is null) "
        "or (embedded and len(same_gene_embedded) > 0) "
        "or (vector_sha256 is not null and not regexp_full_match(vector_sha256, '[0-9a-f]{64}')) "
        "order by 1 limit 5",
    )
    if bad:
        return failing("rows whose vector, reason and status disagree", [r[0] for r in bad])
    counts = sql.rows(
        tables,
        "select reason_code, count(*) from c where not embedded group by 1 order by 1",
    )
    embedded = sql.count(tables, "select count(*) from c where embedded")
    words = ", ".join(f"{n} {code}" for code, n in counts) or "none"
    return passing(f"{embedded} embedded; without a vector, each with its reason: {words}")


def _nothing_unexplained(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"c": context.table("embedding_coverage")},
        "select accession from c where reason_code = 'unexplained' order by 1",
    )
    if found:
        return failing(
            f"{len(found)} protein(s) in the embedded set but missing from the file",
            [r[0] for r in found],
        )
    return passing("every protein without a vector is explained by length or by the gene set")


def _compact_vectors_well_formed(context: CheckContext) -> CheckOutcome:
    tables = {"v": context.table("compact_vectors"), "c": context.table("embedding_coverage")}
    bad = sql.rows(
        tables,
        "select coalesce(v.accession, c.accession) from v full join "
        "(select accession from c where embedded) c using (accession) "
        "where v.accession is null or c.accession is null "
        f"or octet_length(v.vector) <> {COMPONENTS} "
        "order by 1 limit 5",
    )
    if bad:
        return failing("compact vectors missing, extra or not 256 bytes", [r[0] for r in bad])
    zero = [
        a
        for a, v in zip(
            context.table("compact_vectors").column("accession"),
            context.table("compact_vectors").column("vector"),
            strict=True,
        )
        if isinstance(v, bytes) and not any(v)
    ]
    if zero:
        return failing("compact vectors that are all zeros", zero)
    return passing(
        f"one {COMPONENTS}-byte vector for each of {context.table('compact_vectors').num_rows} "
        "embedded proteins"
    )


def _vectors_are_the_measured_ones(context: CheckContext) -> CheckOutcome:
    provenance = context.derived[PROJECTION_ID].provenance
    measured = provenance.get("measured_vectors_sha256")
    if context.profile != "full":
        return passing(
            "the sample's vectors are a subset of the full set, on which recall was measured"
        )
    digest = vectors_digest(context.table("compact_vectors"))
    if digest != measured:
        return failing(
            f"the compact vectors' SHA-256 is {digest[:16]}…, but the recall in the release was "
            f"measured on {str(measured)[:16]}…"
        )
    return passing("the compact vectors are byte for byte the ones whose recall was measured")


EMBEDDINGS_STAGE: Final = Stage(
    name="embeddings",
    version=1,
    sources=("uniprot",),
    artifacts=(embeddings.EMBEDDINGS_ARTIFACT, embeddings.PROTEOME_ARTIFACT),
    inputs=("proteins",),
    outputs=(EMBEDDING_COVERAGE, COMPACT_VECTORS),
    run=_run_embeddings,
    derived=(PROJECTION_ID,),
    checks=(
        Check(
            "embedding_coverage: one row for every protein",
            "embedding_coverage",
            "A protein dropped from the map without a trace.",
            "error",
            _coverage_pairs,
        ),
        Check(
            "embedding_coverage: every protein without a vector has a reason",
            "embedding_coverage",
            "A gap shown to a reader with no explanation, or a vector and a reason on one row.",
            "error",
            _every_gap_has_a_reason,
        ),
        Check(
            "embedding_coverage: no gap is unexplained",
            "embedding_coverage",
            "UniProt changing what it embeds without anyone noticing.",
            "warning",
            _nothing_unexplained,
        ),
        Check(
            "compact_vectors: one well-formed vector per embedded protein",
            "compact_vectors",
            "A missing, truncated or empty vector making search silently skip a protein.",
            "error",
            _compact_vectors_well_formed,
        ),
        Check(
            "compact_vectors: the bytes whose recall was measured",
            "compact_vectors",
            "Publishing a recall figure for vectors other than the ones shipped.",
            "error",
            _vectors_are_the_measured_ones,
        ),
    ),
)

# --- keyword list and colour classes ----------------------------------------


def _run_keyword_list(inputs: StageInputs) -> StageOutput:
    return StageOutput(
        tables={
            KEYWORD_LIST.name: keyword_table(read_keyword_list(inputs.artifact(KEYWORD_ARTIFACT)))
        }
    )


def _keyword_ids_unique(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"k": context.table("keyword_list")},
        "select keyword_id from k where not regexp_full_match(keyword_id, 'KW-[0-9]{4}') "
        "union all select keyword_id from k group by 1 having count(*) > 1 order by 1 limit 5",
    )
    if found:
        return failing("malformed or repeated keyword ids", [r[0] for r in found])
    return passing(f"{context.table('keyword_list').num_rows} keywords, ids unique")


def _protein_keywords_listed(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"k": context.table("keyword_list"), "p": context.table("keywords")},
        "select distinct p.keyword_id || ' ' || p.keyword from p left join k using (keyword_id) "
        "where k.keyword_id is null or k.keyword <> p.keyword order by 1 limit 5",
    )
    if found:
        return failing(
            "protein keywords missing from the list or named differently", [r[0] for r in found]
        )
    return passing("every keyword on a protein is in the keyword list, with the same name")


KEYWORD_LIST_STAGE: Final = Stage(
    name="keyword_list",
    version=1,
    sources=("uniprot",),
    artifacts=(KEYWORD_ARTIFACT,),
    inputs=(),
    outputs=(KEYWORD_LIST,),
    run=_run_keyword_list,
    checks=(
        Check(
            "keyword_list: ids are unique and well formed",
            "keyword_list",
            "Two categories for one keyword, making the colour rule ambiguous.",
            "error",
            _keyword_ids_unique,
        ),
    ),
)


def _run_classes(inputs: StageInputs) -> StageOutput:
    tables = {"k": inputs.table("keyword_list"), "p": inputs.table("keywords")}
    role_ids = {
        str(r[0])
        for r in sql.rows(
            tables,
            "select keyword_id from k "
            "where category in ('Molecular function', 'Biological process')",
        )
    }
    held: dict[str, list[str]] = {}
    for accession, keyword_id in sql.rows(tables, "select accession, keyword_id from p"):
        held.setdefault(str(accession), []).append(str(keyword_id))
    accessions = [str(a) for a in inputs.table("proteins").column("accession")]
    labels = dict(classes.ALL_CLASSES)
    assigned = [classes.assign(held.get(a, []), role_ids) for a in accessions]
    counts: dict[str, int] = {}
    for a in assigned:
        counts[a.class_id] = counts.get(a.class_id, 0) + 1
    table = build_table(
        COLOUR_CLASSES,
        {
            "accession": accessions,
            "class_id": [a.class_id for a in assigned],
            "class_label": [labels[a.class_id] for a in assigned],
            "deciding_keyword_id": [a.keyword_id for a in assigned],
        },
    )
    report = {
        "counts": {cid: counts.get(cid, 0) for cid, _ in classes.ALL_CLASSES},
        "review_status": classes.REVIEW_STATUS,
    }
    return StageOutput(tables={COLOUR_CLASSES.name: table}, report=report)


def _rule_keywords_exist(context: CheckContext) -> CheckOutcome:
    known = dict(
        zip(
            (str(k) for k in context.table("keyword_list").column("keyword_id")),
            (str(k) for k in context.table("keyword_list").column("keyword")),
            strict=True,
        )
    )
    wrong = [
        f"{kid} {name!r} is {known.get(kid)!r}"
        for kid, name in classes.rule_keywords().items()
        if known.get(kid) != name
    ]
    if wrong:
        return failing("the colour rule names keywords that are not UniProt's", wrong)
    return passing(f"all {len(classes.rule_keywords())} keywords in the colour rule are UniProt's")


def _one_class_each(context: CheckContext) -> CheckOutcome:
    tables = {"p": context.table("proteins"), "c": context.table("colour_classes")}
    found = sql.rows(
        tables,
        "select coalesce(p.accession, c.accession) from p full join c using (accession) "
        "where p.accession is null or c.accession is null order by 1 limit 5",
    )
    valid = {cid for cid, _ in classes.ALL_CLASSES}
    unknown = sorted({str(c) for c in context.table("colour_classes").column("class_id")} - valid)
    if found or unknown:
        return failing(
            "proteins without exactly one known class", [*map(str, (r[0] for r in found)), *unknown]
        )
    return passing(f"one of {len(valid)} classes for every protein")


CLASSES_STAGE: Final = Stage(
    name="classes",
    version=1,
    sources=("uniprot",),
    artifacts=(),
    inputs=("proteins", "keywords", "keyword_list"),
    outputs=(COLOUR_CLASSES,),
    run=_run_classes,
    checks=(
        Check(
            "colour_classes: the rule's keywords are UniProt's",
            "colour_classes",
            "A keyword id renamed or reused upstream, silently changing what a colour means.",
            "error",
            _rule_keywords_exist,
        ),
        Check(
            "colour_classes: one class for every protein",
            "colour_classes",
            "A point drawn with no colour, or with a colour the legend does not explain.",
            "error",
            _one_class_each,
        ),
        Check(
            "colour_classes: every protein keyword is in UniProt's list",
            "colour_classes",
            "Keywords the rule cannot see because the pinned list and the XML disagree.",
            "error",
            _protein_keywords_listed,
        ),
    ),
)

# --- map positions ----------------------------------------------------------


def _run_map(inputs: StageInputs) -> StageOutput:
    pinned = read_parquet(inputs.derived_path(MAP_ID), PINNED_MAP)
    rows = {
        str(a): (s, x, y, g)
        for a, s, x, y, g in zip(
            pinned.column("accession"),
            pinned.column("vector_sha256"),
            pinned.column("x"),
            pinned.column("y"),
            pinned.column("group"),
            strict=True,
        )
    }
    accessions = sorted({str(a) for a in inputs.table("proteins").column("accession")} | set(rows))
    columns: dict[str, list[object]] = {n: [] for n in MAP_POSITIONS.column_names}
    for accession in accessions:
        found = rows.get(accession)
        columns["accession"].append(accession)
        columns["placed"].append(found is not None)
        columns["pinned_vector_sha256"].append(found[0] if found else None)
        columns["x"].append(found[1] if found else None)
        columns["y"].append(found[2] if found else None)
        columns["group"].append(found[3] if found else None)
    table = build_table(MAP_POSITIONS, columns)
    return StageOutput(
        tables={MAP_POSITIONS.name: table},
        report={"pinned_rows": pinned.num_rows, "placed": sum(1 for a in accessions if a in rows)},
    )


def _placed_iff_embedded(context: CheckContext) -> CheckOutcome:
    tables = {
        "m": context.table("map_positions"),
        "c": context.table("embedding_coverage"),
    }
    found = sql.rows(
        tables,
        "select m.accession || case "
        "when c.accession is null then ' is not a protein of this release' "
        "when m.placed and not c.embedded then ' is placed without an embedding' "
        "else ' is embedded but not placed' end "
        "from m left join c using (accession) "
        "where c.accession is null or m.placed <> c.embedded order by 1 limit 5",
    )
    if found:
        return failing(
            "the pinned layout does not cover exactly the embedded proteins", [r[0] for r in found]
        )
    placed = sql.count(tables, "select count(*) from m where placed")
    return passing(f"{placed} proteins placed, exactly those with an embedding")


def _positions_match_vectors(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"m": context.table("map_positions"), "c": context.table("embedding_coverage")},
        "select m.accession from m join c using (accession) where m.placed and "
        "m.pinned_vector_sha256 is distinct from c.vector_sha256 order by 1",
    )
    if found:
        return failing(
            f"the pinned layout was computed from other vectors for {len(found)} protein(s); "
            "it is refused. Compute it again with python -m forge derive map",
            [r[0] for r in found],
        )
    return passing("every position was computed from the vector this build reads")


def _positions_finite(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"m": context.table("map_positions")},
        'select accession from m where placed and (x is null or y is null or "group" is null '
        "or not isfinite(x) or not isfinite(y)) or (not placed and (x is not null or y is not "
        'null or "group" is not null)) order by 1 limit 5',
    )
    if found:
        return failing(
            "positions missing, infinite or given to unplaced proteins", [r[0] for r in found]
        )
    return passing("every placed protein has a finite position and a group; no other has one")


MAP_STAGE: Final = Stage(
    name="map",
    version=1,
    sources=("uniprot",),
    artifacts=(),
    inputs=("proteins", "embedding_coverage"),
    outputs=(MAP_POSITIONS,),
    run=_run_map,
    derived=(MAP_ID,),
    checks=(
        Check(
            "map_positions: placed exactly when embedded",
            "map_positions",
            "A position invented for a protein with no embedding, or an embedded protein left off.",
            "error",
            _placed_iff_embedded,
        ),
        Check(
            "map_positions: the layout matches the vectors it was computed from",
            "map_positions",
            "A pinned layout reused after the embeddings changed underneath it.",
            "error",
            _positions_match_vectors,
        ),
        Check(
            "map_positions: positions are finite, and only placed proteins have them",
            "map_positions",
            "A point the renderer cannot draw, or a position on a protein shown as unplaced.",
            "error",
            _positions_finite,
        ),
    ),
)

# --- groups -----------------------------------------------------------------


def _membership(table: Table) -> dict[str, int]:
    return {
        str(a): int(str(g))
        for a, placed, g in zip(
            table.column("accession"), table.column("placed"), table.column("group"), strict=True
        )
        if placed and g is not None
    }


def _run_groups(inputs: StageInputs) -> StageOutput:
    tables = {
        "kw": inputs.table("keywords"),
        "kl": inputs.table("keyword_list"),
        "cm": inputs.table("comments"),
        "go": inputs.table("go_annotations"),
        "ev": inputs.table("evidence_codes"),
    }
    categories = {
        str(k): str(c) for k, c in sql.rows(tables, "select keyword_id, category from kl")
    }
    automatic = {
        str(r[0]) for r in sql.rows(tables, "select code from ev where assertion = 'automatic'")
    }
    terms = protein_terms(
        [
            (str(a), str(k), str(n))
            for a, k, n in sql.rows(tables, "select accession, keyword_id, keyword from kw")
        ],
        categories,
        [
            (str(a), str(t))
            for a, t in sql.rows(tables, "select accession, text from cm where type = 'similarity'")
        ],
        [
            (str(a), str(g), str(t), str(e))
            for a, g, t, e in sql.rows(
                tables, "select accession, go_id, term, evidence_code from go"
            )
        ],
        automatic,
    )
    positions = inputs.table("map_positions")
    membership = _membership(positions)
    tests = term_tests(membership, terms)
    ranked = ranked_significant(tests)
    rank_of = {(g, t.term): i + 1 for g, ts in ranked.items() for i, t in enumerate(ts)}
    names = name_groups(ranked)

    xy = {
        str(a): (float(str(x)), float(str(y)))
        for a, x, y in zip(
            positions.column("accession"), positions.column("x"), positions.column("y"), strict=True
        )
        if x is not None and y is not None
    }
    sizes = Counter(membership.values())
    places = name_places(xy, membership)
    group_ids = sorted(sizes)
    columns: dict[str, list[object]] = {n: [] for n in GROUPS.column_names}
    for group in group_ids:
        name = names.get(group)
        label = name.test.term if name else None
        place = places[group]
        columns["group"].append(group)
        columns["size"].append(sizes[group])
        columns["place_accession"].append(place.accession)
        columns["place_x"].append(place.x)
        columns["place_y"].append(place.y)
        columns["place_nearest"].append(place.nearest)
        columns["place_own"].append(place.own)
        columns["label"].append(name.text if name else None)
        columns["label_term_id"].append(label.term_id if label else None)
        columns["label_source"].append(label.source if label else None)
        columns["label_term"].append(label.name if label else None)
        columns["label_wording"].append(name.wording if name else None)
    group_table = build_table(GROUPS, columns)
    term_table = build_table(
        GROUP_TERMS,
        {
            "group": [t.group for t in tests],
            "source": [t.term.source for t in tests],
            "term_id": [t.term.term_id for t in tests],
            "term": [t.term.name for t in tests],
            "count": [t.count for t in tests],
            "group_size": [t.group_size for t in tests],
            "background_count": [t.background_count for t in tests],
            "background_size": [t.background_size for t in tests],
            "fold": [t.fold for t in tests],
            "p_value": [t.p_value for t in tests],
            "q_value": [t.q_value for t in tests],
            "significant": [t.significant for t in tests],
            "rank": [rank_of.get((t.group, t.term)) for t in tests],
        },
    )
    labels = {g: (names[g].text if g in names else None) for g in group_ids}
    report = {
        "groups": len(group_ids),
        "named": len(names),
        "reworded": sum(1 for n in names.values() if n.wording == "reworded"),
        "tests": len(tests),
        "significant_tests": sum(1 for t in tests if t.significant),
        "families": families.family_report(membership, terms, labels, inputs.table("proteins")),
    }
    return StageOutput(
        tables={GROUPS.name: group_table, GROUP_TERMS.name: term_table}, report=report
    )


def _ranks_follow_the_test(context: CheckContext) -> CheckOutcome:
    found = sql.rows(
        {"t": context.table("group_terms")},
        'select "group" from t '
        "where significant <> (q_value <= 0.01 and fold >= 2 and count >= 3) "
        "or (rank is null) = (significant and count >= 0.2 * group_size) "
        "order by 1 limit 5",
    )
    if found:
        return failing("ranks that do not follow the test results", [r[0] for r in found])
    return passing(
        "every term that is significant and shared by a fifth of its group's members is "
        "ranked, and no other"
    )


def _ranked_tests(table: Table) -> dict[int, list[TermTest]]:
    rows = sql.rows(
        {"t": table},
        'select "group", source, term_id, term, count, group_size, background_count, '
        'background_size, p_value, q_value from t where rank is not null order by "group", rank',
    )
    ranked: dict[int, list[TermTest]] = {}
    for g, source, term_id, term, count, size, b_count, b_size, p, q in rows:
        group = int(str(g))
        ranked.setdefault(group, []).append(
            TermTest(
                group,
                Term(str(source), str(term_id), str(term)),
                int(str(count)),
                int(str(size)),
                int(str(b_count)),
                int(str(b_size)),
                float(str(p)),
                float(str(q)),
            )
        )
    return ranked


def _names_follow_the_rule(context: CheckContext) -> CheckOutcome:
    """Check the names against the rule's properties, not by running the naming again."""
    ranked = _ranked_tests(context.table("group_terms"))
    rows = sql.rows(
        {"g": context.table("groups")},
        'select "group", label, label_term_id, label_source, label_term, label_wording from g '
        'order by "group"',
    )
    problems: list[str] = []
    names: dict[int, GroupName] = {}
    for g, label, term_id, source, term, wording in rows:
        group = int(str(g))
        fields = (label, term_id, source, term, wording)
        if label is None:
            if any(f is not None for f in fields):
                problems.append(f"group {group}: no name but a term or wording")
            continue
        test = next(
            (
                t
                for t in ranked.get(group, ())
                if (t.term.term_id, t.term.source) == (term_id, source)
            ),
            None,
        )
        if test is None or test.term.name != term or wording not in WORDINGS:
            problems.append(f"group {group}: {label!r} is not one of its ranked terms")
            continue
        names[group] = GroupName(str(label), str(wording), test)
    problems += unstable(ranked, names)
    if problems:
        return failing(f"{len(problems)} name(s) that break the naming rule", problems)
    return passing(
        f"{len(names)} of {len(rows)} groups named; no name is a broad term, no two groups "
        "share one, and no group would rather hold a name another group holds less well"
    )


def _names_stand_among_their_own(context: CheckContext) -> CheckOutcome:
    """Count again what lies around each name, in SQL and from the positions alone."""
    tables = {"g": context.table("groups"), "p": context.table("map_positions")}
    rows = sql.rows(
        tables,
        f"""
        with dots as (
            select accession, "group" as own_group, x, y,
                   floor(x::double * {GRID} + 0.5) as gx, floor(y::double * {GRID} + 0.5) as gy
            from p where placed
        ), places as (
            select "group", label, size, place_accession, place_x, place_y, place_own,
                   floor(place_x::double * {GRID} + 0.5) as gx,
                   floor(place_y::double * {GRID} + 0.5) as gy
            from g
        ), near as (
            select places."group", dots.own_group,
                   row_number() over (
                       partition by places."group"
                       order by (dots.gx - places.gx) ** 2 + (dots.gy - places.gy) ** 2, accession
                   ) as nth
            from places cross join dots
        ), counted as (
            select "group", count(*) filter (own_group = "group") as own
            from near where nth <= {NEAREST} group by "group"
        )
        select places."group", label, size, own, place_own,
               coalesce(dots.own_group = places."group" and dots.x = place_x and dots.y = place_y,
                        false)
        from places join counted using ("group")
        left join dots on dots.accession = place_accession
        order by places."group"
        """,
    )
    problems: list[str] = []
    for group, label, size, own, recorded, on_member in rows:
        name = f"group {group}" if label is None else f"{label!r} (group {group})"
        if not on_member:
            problems.append(f"{name} does not stand on one of its own proteins")
        elif own != recorded:
            problems.append(f"{name}: {own} of the nearest are its own, recorded as {recorded}")
        elif label is not None and int(str(size)) >= MAJORITY > int(str(own)):
            problems.append(f"{name}: only {own} of the {NEAREST} nearest proteins are its own")
    if problems:
        return failing(f"{len(problems)} name(s) not among their own proteins", problems)
    return passing(
        f"every name stands on a protein of its group, and in groups of {MAJORITY} or more at "
        f"least {MAJORITY} of the {NEAREST} proteins nearest to it are the group's own"
    )


def _naming_tables_name_real_terms(context: CheckContext) -> CheckOutcome:
    spelled = {
        str(k): str(n)
        for k, n in sql.rows(
            {"kl": context.table("keyword_list"), "t": context.table("group_terms")},
            "select keyword_id, keyword from kl union select distinct term_id, term from t",
        )
    }
    rows = [(k, r.term) for k, r in BROAD_TERMS.items()]
    rows += [(k, r.term) for k, r in REWORDINGS.items()]
    wrong = [
        f"{term_id} {term!r} is {spelled.get(term_id)!r}"
        for term_id, term in rows
        if (
            term != term_id.removeprefix(f"{FAMILY}:")
            if term_id.startswith(f"{FAMILY}:")
            else term_id in spelled and spelled[term_id] != term
        )
    ]
    if wrong:
        return failing("the naming rule spells terms differently from their vocabulary", wrong)
    return passing(
        f"every one of the {len(BROAD_TERMS)} broad terms and {len(REWORDINGS)} rewordings "
        "found in this release is spelled as its vocabulary spells it"
    )


def _q_values_are_benjamini_hochberg(context: CheckContext) -> CheckOutcome:
    """Recompute every q-value from the p-values, independently of forge.atlas.enrichment."""
    p = [float(str(v)) for v in context.table("group_terms").column("p_value")]
    q = [float(str(v)) for v in context.table("group_terms").column("q_value")]
    m = len(p)
    if not all(0.0 <= v <= 1.0 for v in p):
        return failing("p-values outside 0..1")
    # Step-up: walk from the largest p down, keeping the smallest p·m/rank seen.
    ranked = sorted(range(m), key=lambda i: (-p[i], -i))
    expected = [0.0] * m
    smallest = 1.0
    for position, index in enumerate(ranked):
        rank = m - position
        smallest = min(smallest, p[index] * m / rank)
        expected[index] = smallest
    wrong = [
        f"test {i}: q {q[i]!r}, expected {expected[i]!r}"
        for i in range(m)
        if abs(q[i] - expected[i]) > 1e-12 * max(expected[i], 1e-300)
    ]
    if wrong:
        return failing(f"{len(wrong)} q-value(s) that are not Benjamini-Hochberg's", wrong)
    return passing(f"{m} tests; every q-value recomputed and equal to Benjamini-Hochberg's")


GROUPS_STAGE: Final = Stage(
    name="groups",
    version=3,
    sources=("uniprot",),
    artifacts=(),
    inputs=(
        "map_positions",
        "keywords",
        "keyword_list",
        "comments",
        "go_annotations",
        "evidence_codes",
        "proteins",
    ),
    outputs=(GROUPS, GROUP_TERMS),
    run=_run_groups,
    checks=(
        Check(
            "group_terms: ranks follow the test results",
            "group_terms",
            "A term ranked to name a group without passing the test, or a passing term left out.",
            "error",
            _ranks_follow_the_test,
        ),
        Check(
            "groups: names follow the naming rule",
            "groups",
            "A broad term on the map, two groups under one name, or a group denied a name it "
            "describes better than the group holding it.",
            "error",
            _names_follow_the_rule,
        ),
        Check(
            "groups: names stand among their own proteins",
            "groups",
            "A name written over another group's proteins.",
            "error",
            _names_stand_among_their_own,
        ),
        Check(
            "groups: the naming rule's terms are the vocabularies'",
            "groups",
            "A broad term or a rewording keyed to an identifier that now means something else.",
            "error",
            _naming_tables_name_real_terms,
        ),
        Check(
            "group_terms: q-values are Benjamini-Hochberg's",
            "group_terms",
            "Raw p-values passed off as corrected, which would label groups by chance.",
            "error",
            _q_values_are_benjamini_hochberg,
        ),
    ),
)

ATLAS_STAGES: Final[tuple[Stage, ...]] = (
    EMBEDDINGS_STAGE,
    KEYWORD_LIST_STAGE,
    CLASSES_STAGE,
    MAP_STAGE,
    GROUPS_STAGE,
)
