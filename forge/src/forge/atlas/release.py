"""Write an atlas release: what the app needs to draw the real proteome on the similarity map.

Same family as Phase 1's sample release, so the Worker route and the shared
naming rule apply unchanged: content-hashed data files and one `manifest.json`.
Every per-protein file has one row per reviewed human protein, in one order,
by accession. Formats are written down in `docs/formats/`.

    points        points/1        position and colour class; NaN for no position
    proteins      protein-index/1 accession, gene symbol, name, class, score, length, group
    groups        groups/2        each group's size, name, where it stands and the terms behind it
    vectors       vectors-q8/0    compact vectors for search; absent rows marked
    unplaced      unplaced/0      every protein with no position, and why
    other-names   other-names/1   other names of each protein and of its parts, with their sources
    closest-pack  closest-pack/1  each protein's ten closest by its whole vector
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from collections.abc import Mapping
from pathlib import Path
from typing import Final

from forge.atlas import classes
from forge.atlas.closest import closest_files
from forge.atlas.groups import COUNT_MIN, COVERAGE_MIN, FOLD_MIN, Q_MAX, TERMS_KEPT
from forge.atlas.map_shapes import map_shape_files
from forge.atlas.names import BROAD_TERMS, REWORDINGS, name_key, shown_text
from forge.atlas.places import NEAREST
from forge.atlas.projection import COMPONENTS
from forge.atlas.projection import DERIVED_ID as PROJECTION_ID
from forge.atlas.stage import MAP_ID
from forge.atlas.terms import Term
from forge.atlas.vectors import FORMAT_NAME as VECTORS_FORMAT
from forge.atlas.vectors import encode_vectors
from forge.identity.other_names import OTHER_NAMES
from forge.identity.other_names import SOURCES as NAME_SOURCES
from forge.pipeline import sql
from forge.pipeline.arrow import Table
from forge.pipeline.folder import replace_release
from forge.pipeline.manifest import sources_section
from forge.pipeline.runner import BuildResult
from forge.points import FORMAT_NAME_V1 as POINTS_FORMAT
from forge.points import MapPoint, encode_points_v1
from forge.release_names import MANIFEST_FILE, is_servable
from forge.structures.release import structure_files
from forge.structures.stage import SUPPLEMENT_ID
from forge.structures.tables import COVERAGE, MODELS
from forge.uniprot.reading import curated_files

RELEASE_FORMAT: Final = "release/1"
INDEX_FORMAT: Final = "protein-index/1"
GROUPS_FORMAT: Final = "groups/2"
UNPLACED_FORMAT: Final = "unplaced/0"
OTHER_NAMES_FORMAT: Final = "other-names/1"
HASH_PREFIX: Final = 16
FIRST_PAINT_TARGET_BYTES: Final = 200_000
_OWN_FILE: Final = re.compile(
    r"\A(?:points|proteins|groups|vectors|unplaced|other-names|closest|closest-pack|shape-directory|shape-pack|backbones|curated"
    r"|(?:structure|annotations)-[0-9]+)\.[0-9a-f]{16}\.(?:bin|json)\Z"
)
LIMITS: Final = (
    "Only nearness to close neighbours means anything: proteins placed together have similar "
    "ProtT5 embeddings. Distances between far-apart groups are not meaningful.",
    "The map is a prediction from a language model of protein sequences, not a measurement.",
    "Proteins without an embedding are not placed; each is listed with the reason.",
    "Colour classes are GenomeCanvas's proposal over UniProt's curated keywords and need "
    "review by a biologist.",
)


def release_name(profile: str) -> str:
    return f"atlas-{profile}"


def _json(document: object, *, indent: int | None) -> bytes:
    separators = (",", ": ") if indent is not None else (",", ":")
    text = json.dumps(
        document, sort_keys=True, ensure_ascii=False, indent=indent, separators=separators
    )
    return (text + "\n").encode("utf-8")


def _named(stem: str, data: bytes, extension: str) -> str:
    name = f"{stem}.{hashlib.sha256(data).hexdigest()[:HASH_PREFIX]}.{extension}"
    if not is_servable(name):
        raise ValueError(f"{name} breaks the release naming rule")
    return name


def _float(value: object) -> float:
    return float(str(value))


def build_atlas_files(result: BuildResult) -> dict[str, bytes]:
    """Every file of the atlas release by name, `manifest.json` included."""
    t = result.tables
    rows = sql.rows(
        {
            "p": t["proteins"],
            "c": t["colour_classes"],
            "m": t["map_positions"],
            "e": t["embedding_coverage"],
            "v": t["compact_vectors"],
        },
        "select p.accession, p.gene_symbol, p.protein_name, p.annotation_score, p.length, "
        'c.class_id, m.placed, m.x, m.y, m."group", e.reason_code, e.reason, '
        "e.same_gene_embedded, v.vector "
        "from p join c using (accession) join m using (accession) join e using (accession) "
        "left join v using (accession) order by p.accession",
    )
    if len(rows) != t["proteins"].num_rows:
        raise ValueError("the atlas tables do not pair up one row per protein")
    class_ids = [cid for cid, _ in classes.ALL_CLASSES]
    category = {cid: i for i, cid in enumerate(class_ids)}

    points = encode_points_v1(
        [
            MapPoint(
                _float(r[7]) if r[6] else None,
                _float(r[8]) if r[6] else None,
                category[str(r[5])],
            )
            for r in rows
        ]
    )
    index = _json(
        {
            "format": INDEX_FORMAT,
            "rows": [
                {
                    "accession": r[0],
                    "annotation_score": r[3],
                    "category": r[5],
                    "gene_symbol": r[1],
                    "group": r[9],
                    "length": r[4],
                    "name": r[2],
                }
                for r in rows
            ],
        },
        indent=None,
    )
    vectors = encode_vectors(
        [bytes(r[13]) if isinstance(r[13], bytes) else None for r in rows], COMPONENTS
    )
    unplaced = _json(
        {
            "format": UNPLACED_FORMAT,
            "rows": [
                {
                    "accession": r[0],
                    "reason": r[11],
                    "reason_code": r[10],
                    "row": i,
                    "same_gene_placed": list(r[12]) if isinstance(r[12], list) else [],
                }
                for i, r in enumerate(rows)
                if not r[6]
            ],
        },
        indent=None,
    )
    groups = _json(_groups_document(result), indent=None)

    files = {
        "points": (_named("points", points, "bin"), points, POINTS_FORMAT),
        "proteins": (_named("proteins", index, "json"), index, INDEX_FORMAT),
        "groups": (_named("groups", groups, "json"), groups, GROUPS_FORMAT),
        "vectors": (_named("vectors", vectors, "bin"), vectors, VECTORS_FORMAT),
        "unplaced": (_named("unplaced", unplaced, "json"), unplaced, UNPLACED_FORMAT),
    }
    accessions = [str(row[0]) for row in rows]
    other_names = _json(_other_names_document(t[OTHER_NAMES.name], accessions), indent=None)
    files["other-names"] = (
        _named("other-names", other_names, "json"),
        other_names,
        OTHER_NAMES_FORMAT,
    )
    for key, data, extension, fmt in closest_files(t, accessions):
        files[key] = (_named(key, data, extension), data, fmt)
    for key, data, extension, fmt in structure_files(t, accessions):
        files[key] = (_named(key, data, extension), data, fmt)
    blocks = [data for key, (_, data, _) in files.items() if key.startswith("structure-")]
    for key, data, extension, fmt in map_shape_files(
        points, accessions, blocks, files["backbones"][1]
    ):
        files[key] = (_named(key, data, extension), data, fmt)
    for key, data, extension, fmt in curated_files(t, accessions):
        files[key] = (_named(key, data, extension), data, fmt)
    placed = sum(1 for r in rows if r[6])
    coverage = Counter(t[COVERAGE.name].column("status"))
    manifest = {
        "categories": [{"id": cid, "label": label} for cid, label in classes.ALL_CLASSES],
        "category_rule": {
            "order": [
                {"id": c.id, "keywords": dict(sorted(c.keywords.items()))} for c in classes.CLASSES
            ],
            "rule": (
                "A protein takes the first class, in this order, one of whose UniProt keywords it "
                "carries; otherwise other if it has any Molecular function or Biological process "
                "keyword, otherwise not classified."
            ),
            "status": classes.REVIEW_STATUS,
        },
        "files": {
            key: {"bytes": len(data), "format": fmt, "path": path, "sha256": _sha(data)}
            for key, (path, data, fmt) in files.items()
        },
        "first_paint": {
            "bytes": len(points),
            "target_bytes": FIRST_PAINT_TARGET_BYTES,
            "what": "the points file, all a first paint of the whole map needs",
        },
        "format": RELEASE_FORMAT,
        "limits": list(LIMITS),
        "map": _map_section(result),
        "placed_count": placed,
        "profile": result.profile,
        "release": release_name(result.profile),
        "row_count": len(rows),
        "sample": result.profile == "sample",
        "sources": sources_section(result),
        "structures": {
            "kind": "predicted",
            "source": "alphafold-db",
            "protein_counts": {
                status: coverage[status] for status in ("single", "fragments", "missing")
            },
            "model_count": t[MODELS.name].num_rows,
            "supplement_sha256": result.derived[SUPPLEMENT_ID].variant(result.profile).sha256,
        },
        "tables": {
            "code_fingerprint": result.code_fingerprint,
            "release": f"tables-{result.profile}",
        },
    }
    if result.profile == "sample":
        manifest["sample_notice"] = (
            f"Sample data: {len(rows)} of the reviewed human proteins, chosen by rule to cover "
            "awkward cases. Their positions are the full map's; the groups' sizes and labels "
            "are computed within the sample, and the quality figures describe the full map."
        )
    out = {path: data for path, data, _ in files.values()}
    # Both the directory and the point buffer must fit the cold map transfer.
    out[MANIFEST_FILE] = _json(manifest, indent=None)
    return out


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _other_names_document(table: Table, accessions: list[str]) -> dict[str, object]:
    """One list per protein, in the release's row order: a name, its sources, the next name …

    The sources of a name are one whole number, the sum of the `bit`s of those that give it.
    """
    bits = {source.id: 1 << i for i, source in enumerate(NAME_SOURCES)}
    held: dict[str, list[object]] = {accession: [] for accession in accessions}
    for accession, name, given_by in sql.rows(
        {"n": table}, "select accession, name, given_by from n order by accession, name_index"
    ):
        sources = [str(s) for s in given_by] if isinstance(given_by, list) else []
        held[str(accession)] += [name, sum(bits[s] for s in sources)]
    return {
        "format": OTHER_NAMES_FORMAT,
        "kind": "curated",
        "names": [held[accession] for accession in accessions],
        "sources": [
            {
                "bit": bits[s.id],
                "id": s.id,
                "label": s.label,
                "of": s.of,
                "source": s.source,
                "what": s.what,
            }
            for s in NAME_SOURCES
        ],
    }


def _groups_document(result: BuildResult) -> dict[str, object]:
    t = result.tables
    groups = sql.rows(
        {"g": t["groups"]},
        'select "group", size, label, label_term_id, label_source, label_term, label_wording, '
        'place_accession, place_x, place_y, place_nearest, place_own from g order by "group"',
    )
    named = {name_key(str(row[2])): row[0] for row in groups if row[2] is not None}
    terms = sql.rows(
        {"t": t["group_terms"]},
        'select "group", rank, source, term_id, term, count, fold, p_value, q_value from t '
        'where rank is not null order by "group", rank',
    )
    listed: dict[int, list[dict[str, object]]] = {}
    evidence: dict[tuple[int, str, str], dict[str, object]] = {}
    for g, rank, source, term_id, term, count, fold, p, q in terms:
        group, numbers = int(str(g)), {"count": count, "fold": fold, "p_value": p, "q_value": q}
        evidence[(group, str(source), str(term_id))] = {"rank": rank, **numbers}
        if int(str(rank)) > TERMS_KEPT:
            continue
        shown = shown_text(Term(str(source), str(term_id), str(term)))[0]
        listed.setdefault(group, []).append(
            {
                "broad": term_id in BROAD_TERMS,
                "names_group": named.get(name_key(shown)),
                "rank": rank,
                "source": source,
                "term": term,
                "term_id": term_id,
                **numbers,
            }
        )
    return {
        "format": GROUPS_FORMAT,
        "groups": [
            {
                "group": g,
                "label": label,
                "name": None
                if label is None
                else {
                    "source": source,
                    "term": term,
                    "term_id": term_id,
                    "text": label,
                    "wording": wording,
                    **evidence[(int(str(g)), str(source), str(term_id))],
                },
                "place": {"accession": accession, "at": [x, y], "nearest": nearest, "own": own},
                "size": size,
                "terms": listed.get(int(str(g)), []),
            }
            for (
                g,
                size,
                label,
                term_id,
                source,
                term,
                wording,
                accession,
                x,
                y,
                nearest,
                own,
            ) in groups
        ],
        "rule": {
            "broad_terms": [
                {"reason": row.reason, "term": row.term, "term_id": term_id}
                for term_id, row in sorted(BROAD_TERMS.items())
            ],
            "count_min": COUNT_MIN,
            "coverage_min": COVERAGE_MIN,
            "fold_min": FOLD_MIN,
            "naming": (
                "A group is named by its most significant term that at least a fifth of its "
                "members carry and that is not a broad term. When two groups would show the "
                "same name, ignoring case, hyphens and spacing, the group where the larger "
                "share of members carry it keeps it and the other takes its next term; a "
                "group left without one has no name. A name whose first word is all lower "
                "case is shown with a capital first letter; the rewordings listed here are "
                "GenomeCanvas's, and each name keeps its term in the vocabulary's words."
            ),
            "place": (
                f"A name stands on the member of its group with the most of the group among the "
                f"{NEAREST} placed proteins nearest to it, itself included; among equals, on the "
                "one with the most of the group among as many nearest proteins as the group has "
                "members, then on the one closest to those, then on the first accession."
            ),
            "q_max": Q_MAX,
            "rewordings": [
                {
                    "reason": row.reason,
                    "term": row.term,
                    "term_id": term_id,
                    "wording": row.wording,
                }
                for term_id, row in sorted(REWORDINGS.items())
            ],
            "test": (
                "One-sided hypergeometric test of each annotation in each group against all "
                "placed proteins, Benjamini-Hochberg over every test in the release."
            ),
        },
    }


def _map_section(result: BuildResult) -> dict[str, object]:
    projection = result.derived[PROJECTION_ID]
    similarity = result.derived[MAP_ID]
    p = projection.provenance
    m = similarity.provenance
    return {
        "compression": {
            key: p[key]
            for key in (
                "alternatives",
                "chosen_size",
                "choice_rule",
                "method",
                "recall_definition",
                "sizes_tried",
            )
            if key in p
        },
        "function_transfer": m.get("function_transfer"),
        "groups": m.get("groups"),
        "layout": m.get("layout"),
        "provenance": {
            name: {
                "command": artifact.provenance.get("command"),
                "computed_on": artifact.provenance.get("computed_on"),
                "inputs": dict(sorted(artifact.inputs.items())),
                "libraries": artifact.provenance.get("libraries"),
                "path": artifact.variant(result.profile).path,
                "sha256": artifact.variant(result.profile).sha256,
            }
            for name, artifact in sorted(result.derived.items())
            if name in (PROJECTION_ID, MAP_ID)
        },
        "kind": "predicted",
    }


def write_atlas(files: Mapping[str, bytes], out_dir: Path) -> None:
    replace_release(files, out_dir, _OWN_FILE)
