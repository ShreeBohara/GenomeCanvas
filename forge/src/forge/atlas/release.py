"""Write an atlas release: what the app needs to draw the real proteome on the similarity map.

Same family as Phase 1's sample release, so the Worker route and the shared
naming rule apply unchanged: content-hashed data files and one `manifest.json`.
Every per-protein file has one row per reviewed human protein, in one order,
by accession. Formats are written down in `docs/formats/`.

    points        points/1        position and colour class; NaN for no position
    proteins      protein-index/1 accession, gene symbol, name, class, score, length, group
    groups        groups/0        each group's size, centre, label and the terms behind it
    vectors       vectors-q8/0    compact vectors for search; absent rows marked
    unplaced      unplaced/0      every protein with no position, and why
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
from forge.atlas.groups import COUNT_MIN, COVERAGE_MIN, FOLD_MIN, Q_MAX, TERMS_KEPT
from forge.atlas.map_shapes import map_shape_files
from forge.atlas.projection import COMPONENTS
from forge.atlas.projection import DERIVED_ID as PROJECTION_ID
from forge.atlas.stage import MAP_ID
from forge.atlas.vectors import FORMAT_NAME as VECTORS_FORMAT
from forge.atlas.vectors import encode_vectors
from forge.pipeline import sql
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
GROUPS_FORMAT: Final = "groups/0"
UNPLACED_FORMAT: Final = "unplaced/0"
HASH_PREFIX: Final = 16
FIRST_PAINT_TARGET_BYTES: Final = 200_000
_OWN_FILE: Final = re.compile(
    r"\A(?:points|proteins|groups|vectors|unplaced|shape-directory|shape-pack|backbones|curated"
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
    for key, data, extension, fmt in structure_files(t, accessions):
        files[key] = (_named(key, data, extension), data, fmt)
    blocks = [data for key, (_, data, _) in files.items() if key.startswith("structure-")]
    for key, data, extension, fmt in map_shape_files(
        points, accessions, blocks, files["backbones"][1]
    ):
        files[key] = (_named(key, data, extension), data, fmt)
    for key, data, extension, fmt in curated_files(t, [str(row[0]) for row in rows]):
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


def _groups_document(result: BuildResult) -> dict[str, object]:
    t = result.tables
    terms = sql.rows(
        {"t": t["group_terms"]},
        f'select "group", rank, source, term_id, term, count, fold, p_value, q_value from t '
        f'where rank is not null and rank <= {TERMS_KEPT} order by "group", rank',
    )
    by_group: dict[int, list[dict[str, object]]] = {}
    for g, rank, source, term_id, term, count, fold, p, q in terms:
        by_group.setdefault(int(str(g)), []).append(
            {
                "count": count,
                "fold": fold,
                "p_value": p,
                "q_value": q,
                "rank": rank,
                "source": source,
                "term": term,
                "term_id": term_id,
            }
        )
    groups = sql.rows(
        {"g": t["groups"]},
        'select "group", size, centre_x, centre_y, label, label_term_id, label_source from g '
        'order by "group"',
    )
    return {
        "format": GROUPS_FORMAT,
        "groups": [
            {
                "centre": [cx, cy],
                "group": g,
                "label": label,
                "label_source": source,
                "label_term_id": term_id,
                "size": size,
                "terms": by_group.get(int(str(g)), []),
            }
            for g, size, cx, cy, label, term_id, source in groups
        ],
        "rule": {
            "count_min": COUNT_MIN,
            "coverage_min": COVERAGE_MIN,
            "fold_min": FOLD_MIN,
            "q_max": Q_MAX,
            "test": (
                "One-sided hypergeometric test of each annotation in each group against all "
                "placed proteins, Benjamini-Hochberg over every test in the release. A group is "
                "labelled by its most significant passing term that at least a fifth of its "
                "members carry, and otherwise has no label."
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
    """Write the files, first removing this writer's files from an earlier build; manifest last."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.iterdir():
        if old.is_file() and (old.name == MANIFEST_FILE or _OWN_FILE.match(old.name)):
            old.unlink()
    for name, data in sorted(files.items()):
        if name != MANIFEST_FILE:
            (out_dir / name).write_bytes(data)
    (out_dir / MANIFEST_FILE).write_bytes(files[MANIFEST_FILE])
