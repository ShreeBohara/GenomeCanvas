"""`python -m forge derive projection|map|supplement`: compute and pin what a build only reads.

Decision record 12: a result that cannot be reproduced bit for bit on another
machine is computed once, here, and pinned in `forge/derived.lock.json` with its
provenance. The tables it needs come from the stages that read no pinned result,
run here from the lock, because after new downloads are pinned no full release
can be built until these have been computed again. Never part of a build or of CI.
`projection` and `map` need the optional analysis group (`uv sync --group analysis`).

    projection  the 1,024 x 256 integer matrix behind the compact vectors, with
                the neighbour recall it keeps, for the chosen size and the others tried
    map         the two-dimensional layout and the groups, chosen among several
                methods by neighbour preservation, with the function-transfer test
    supplement  the AlphaFold DB models of linked proteins that its human archive lacks
"""

from __future__ import annotations

import hashlib
import json
import platform
import sys
import time
import urllib.error
from collections.abc import Callable, Iterable, Mapping, Set
from dataclasses import replace
from datetime import date
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Final

import numpy as np

from forge import evaluation
from forge.atlas import embeddings
from forge.atlas.projection import COMPONENTS, ENTRY_LIMIT, compact_vectors, encode_projection
from forge.atlas.projection import DERIVED_ID as PROJECTION_ID
from forge.atlas.stage import MAP_ID
from forge.atlas.tables import PINNED_MAP
from forge.atlas.terms import family_levels
from forge.ledger import DEFAULT_LEDGER, parse_ledger, read_ledger
from forge.pipeline import fetch, sql
from forge.pipeline.arrow import Table, build_table, decode_parquet, encode_parquet
from forge.pipeline.derived import (
    DEFAULT_DERIVED,
    DerivedArtifact,
    DerivedLock,
    DerivedVariant,
    format_derived,
    read_derived,
    resolve_derived,
)
from forge.pipeline.fetch import fetch_pinned
from forge.pipeline.lock import FORGE_ROOT, read_lock, verify_file
from forge.pipeline.runner import BuildError, run_build, without_pinned_results
from forge.stages import STAGES
from forge.structures.archive import held_accessions
from forge.structures.inputs import SourceModel, read_snapshot, write_snapshot
from forge.structures.stage import ARCHIVE_ID, SUPPLEMENT_ID
from forge.structures.supplement import MODEL_FOLDER, read_whole_model

SEED: Final = 42
PROJECTION_FILE: Final = "derived/projection.npy"
MAP_FILE: Final = "derived/similarity-map.full.parquet"
SIZES_TRIED: Final = (128, 192, 256, 384, 512)
GRAPH_NEIGHBOURS: Final = 15
RESOLUTIONS_TRIED: Final = (1.0, 3.0, 6.0, 10.0)
# A readability rule, kept apart from the family check so that check stays an
# independent test: the coarsest grouping whose largest group is at most this
# share of the map.
LARGEST_GROUP_SHARE: Final = 0.03
TRANSFER_NEIGHBOURS: Final = 10


def _platform() -> str:
    return f"{platform.system()} {platform.machine()}, Python {platform.python_version()}"


def _tables(cache: Path, today: date) -> dict[str, Table]:
    """Every full table that needs no pinned result, built from the lock or read from the cache."""
    result = run_build(
        without_pinned_results(STAGES),
        lock=read_lock(),
        ledger=parse_ledger(read_ledger(DEFAULT_LEDGER)),
        profile="full",
        today=today,
        cache_root=cache,
        fetch=fetch_pinned,
        log=print,
    )
    if result.failed_errors:
        for check in result.failed_errors:
            print(f"  FAILED {check.name}: {check.detail} {list(check.examples)}", file=sys.stderr)
        raise BuildError(["the tables to derive from failed their checks; nothing was pinned"])
    return result.tables


def _download(artifact_id: str, cache: Path) -> tuple[Path, str]:
    """The verified path of a pinned full download, and its SHA-256."""
    variant = read_lock().artifact(artifact_id).variant("full")
    path = cache / "downloads" / variant.sha256
    if not path.is_file():
        path = fetch_pinned(variant, cache / "downloads", artifact_id)
    verify_file(path, variant, artifact_id)
    return path, variant.sha256


def _embedded(proteins: Table, cache: Path) -> tuple[list[str], dict[str, bytes], str]:
    accessions = sorted(str(a) for a in proteins.column("accession"))
    path, sha = _download(embeddings.EMBEDDINGS_ARTIFACT, cache)
    vectors = embeddings.read_embeddings(path, accessions)
    return sorted(vectors), vectors, sha


def _pin(
    artifact_id: str,
    description: str,
    inputs: Mapping[str, str],
    provenance: Mapping[str, object],
    full_path: str,
    data: bytes,
) -> None:
    (FORGE_ROOT / full_path).parent.mkdir(parents=True, exist_ok=True)
    (FORGE_ROOT / full_path).write_bytes(data)
    variant = DerivedVariant(full_path, len(data), hashlib.sha256(data).hexdigest())
    derived = read_derived()
    previous = derived.artifacts.get(artifact_id)
    # The sample variant is cut from the full one by `forge sample cut`; until
    # then it points at the full file, which a sample build refuses.
    sample = previous.variant("sample") if previous is not None else variant
    artifact = DerivedArtifact(
        artifact_id,
        description,
        dict(inputs),
        dict(provenance),
        {"full": variant, "sample": sample},
    )
    DEFAULT_DERIVED.write_text(
        format_derived(DerivedLock({**derived.artifacts, artifact_id: artifact})), encoding="utf-8"
    )
    print(f"pinned {full_path}: {len(data)} bytes, SHA-256 {variant.sha256}")


def projection(cache: Path, today: date) -> int:
    started = time.monotonic()
    accessions, vectors, sha = _embedded(_tables(cache, today)["proteins"], cache)
    exact = embeddings.exact_integers([vectors[a] for a in accessions])
    unit = evaluation.unit_rows(exact.astype(np.float64))
    truth, _ = evaluation.nearest(unit, 10)
    _, singular, rows = np.linalg.svd(unit, full_matrices=False)
    energy = singular**2 / float(np.sum(singular**2))
    tried: dict[str, dict[str, float]] = {}
    chosen_bytes = b""
    matrix_int = np.zeros((embeddings.DIMENSION, COMPONENTS), dtype="<i2")
    for size in SIZES_TRIED:
        basis = rows[:size].T
        scale = ENTRY_LIMIT / float(np.abs(basis).max())
        integer = np.round(basis * scale).astype("<i2")
        reduced = evaluation.recall_at_k(
            truth, evaluation.nearest(evaluation.unit_rows(unit @ basis), 10)[0]
        )
        if size == COMPONENTS:
            compact = compact_vectors(exact, integer)
            matrix_int = integer
            chosen_bytes = b"".join(row.tobytes() for row in compact)
        else:
            compact = np.round(
                (unit @ basis) / np.abs(unit @ basis).max(axis=1, keepdims=True) * 127
            ).astype(np.int8)
        quantised = evaluation.recall_at_k(
            truth, evaluation.nearest(evaluation.unit_rows(compact.astype(np.float64)), 10)[0]
        )
        tried[str(size)] = {
            "energy_kept": round(float(energy[:size].sum()), 4),
            "recall_at_10_reduced": round(reduced, 4),
            "recall_at_10_one_byte": round(quantised, 4),
            "bytes_per_protein": size,
        }
        print(f"{size}: reduced {reduced:.4f}, one byte {quantised:.4f}", flush=True)
    centred = unit - unit.mean(axis=0)
    _, _, centred_rows = np.linalg.svd(centred, full_matrices=False)
    centred_recall = evaluation.recall_at_k(
        truth,
        evaluation.nearest(evaluation.unit_rows(centred @ centred_rows[:COMPONENTS].T), 10)[0],
    )
    full_one_byte = np.round(unit / np.abs(unit).max(axis=1, keepdims=True) * 127)
    raw_recall = evaluation.recall_at_k(
        truth, evaluation.nearest(evaluation.unit_rows(full_one_byte), 10)[0]
    )
    provenance = {
        "command": "python -m forge derive projection",
        "method": (
            "Right singular vectors of the row-normalised ProtT5 vectors of every embedded "
            "reviewed "
            f"human protein, without centring; the top {COMPONENTS}, as columns, scaled by one "
            f"factor so the largest magnitude is {ENTRY_LIMIT} and rounded to int16. A build "
            "multiplies the exact integer vectors (value x 2^24) by it and rounds each row to "
            "signed bytes with largest magnitude 127, all in integers."
        ),
        "proteins": len(accessions),
        "recall_definition": (
            "For each protein, the share of its ten nearest neighbours by exact cosine similarity "
            "on the original 1,024 values that are still among its ten nearest; mean over proteins."
        ),
        "chosen_size": COMPONENTS,
        "choice_rule": "the smallest size tried whose one-byte recall at 10 is at least 0.9",
        "sizes_tried": tried,
        "alternatives": {
            "centred_pca_256_recall_at_10": round(centred_recall, 4),
            "all_1024_one_byte_recall_at_10": round(raw_recall, 4),
        },
        "measured_vectors_sha256": hashlib.sha256(chosen_bytes).hexdigest(),
        "libraries": {"numpy": version("numpy"), "h5py": version("h5py")},
        "computed_on": _platform(),
    }
    print(f"projection took {time.monotonic() - started:.1f} s")
    passing = [int(s) for s, t in tried.items() if t["recall_at_10_one_byte"] >= 0.9]
    if not passing or min(passing) != COMPONENTS:
        print(
            f"the choice rule picks {min(passing) if passing else None}, not {COMPONENTS}",
            file=sys.stderr,
        )
        return 1
    _pin(
        PROJECTION_ID,
        f"Projection of the 1,024-value ProtT5 vectors to {COMPONENTS} values, as int16.",
        {embeddings.EMBEDDINGS_ARTIFACT: sha},
        provenance,
        PROJECTION_FILE,
        encode_projection(matrix_int),
    )
    return 0


def _layouts() -> dict[str, tuple[str, Callable[[np.ndarray], np.ndarray]]]:
    def pca(unit: np.ndarray) -> np.ndarray:
        centred = unit - unit.mean(axis=0)
        _, _, rows = np.linalg.svd(centred, full_matrices=False)
        result: np.ndarray = centred @ rows[:2].T
        return result

    def umap_layout(neighbours: int, min_dist: float) -> Callable[[np.ndarray], np.ndarray]:
        def run(unit: np.ndarray) -> np.ndarray:
            import umap

            result: np.ndarray = umap.UMAP(
                n_neighbors=neighbours, min_dist=min_dist, metric="cosine", random_state=SEED
            ).fit_transform(unit)
            return result

        return run

    def tsne(perplexity: float) -> Callable[[np.ndarray], np.ndarray]:
        def run(unit: np.ndarray) -> np.ndarray:
            from sklearn.manifold import TSNE

            result: np.ndarray = TSNE(
                n_components=2,
                perplexity=perplexity,
                metric="cosine",
                init="pca",
                random_state=SEED,
            ).fit_transform(unit)
            return result

        return run

    return {
        "pca": ("PCA, first two components of the centred unit vectors", pca),
        "umap_15_0.1": ("UMAP, cosine, 15 neighbours, minimum distance 0.1", umap_layout(15, 0.1)),
        "umap_30_0.05": (
            "UMAP, cosine, 30 neighbours, minimum distance 0.05",
            umap_layout(30, 0.05),
        ),
        "umap_50_0.3": ("UMAP, cosine, 50 neighbours, minimum distance 0.3", umap_layout(50, 0.3)),
        "tsne_30": ("t-SNE, cosine, perplexity 30, PCA initialisation", tsne(30.0)),
        "tsne_50": ("t-SNE, cosine, perplexity 50, PCA initialisation", tsne(50.0)),
    }


def _score(quality: Mapping[str, float]) -> float:
    keys = (
        "trustworthiness_at_10",
        "continuity_at_10",
        "trustworthiness_at_50",
        "continuity_at_50",
    )
    return sum(quality[k] for k in keys) / len(keys)


def _groups(unit: np.ndarray, accessions: list[str]) -> tuple[list[int], dict[str, object]]:
    import networkx as nx

    neighbours, sims = evaluation.nearest(unit, GRAPH_NEIGHBOURS)
    graph = nx.Graph()
    graph.add_nodes_from(range(len(unit)))
    for i, (row, weights) in enumerate(zip(neighbours, sims, strict=True)):
        for j, w in zip(row, weights, strict=True):
            a, b = sorted((i, int(j)))
            weight = max(float(w), 0.0)
            if graph.has_edge(a, b):
                graph[a][b]["weight"] = max(graph[a][b]["weight"], weight)
            else:
                graph.add_edge(a, b, weight=weight)
    tried: dict[str, dict[str, object]] = {}
    results: dict[float, list[int]] = {}
    for resolution in RESOLUTIONS_TRIED:
        communities = nx.community.louvain_communities(
            graph, weight="weight", resolution=resolution, seed=SEED
        )
        ordered = sorted(communities, key=lambda c: (-len(c), min(accessions[i] for i in c)))
        group = [0] * len(unit)
        for number, community in enumerate(ordered):
            for i in community:
                group[i] = number
        sizes = sorted(len(c) for c in ordered)
        results[resolution] = group
        tried[str(resolution)] = {
            "groups": len(ordered),
            "median_size": sizes[len(sizes) // 2],
            "largest": sizes[-1],
            "smallest": sizes[0],
            "modularity": round(float(nx.community.modularity(graph, ordered, weight="weight")), 4),
        }
        print(f"resolution {resolution}: {json.dumps(tried[str(resolution)])}", flush=True)
    limit = LARGEST_GROUP_SHARE * len(unit)
    fitting = [r for r in RESOLUTIONS_TRIED if int(str(tried[str(r)]["largest"])) <= limit]
    chosen = fitting[0] if fitting else RESOLUTIONS_TRIED[-1]
    record: dict[str, object] = {
        "method": (
            "Louvain communities (networkx, seed "
            f"{SEED}) of the graph joining each protein to its {GRAPH_NEIGHBOURS} nearest "
            "neighbours by cosine similarity of the original vectors, edges weighted by that "
            "similarity; numbered by size, largest first"
        ),
        "resolution": chosen,
        "choice_rule": (
            "the coarsest resolution tried whose largest group holds at most "
            f"{LARGEST_GROUP_SHARE:.0%} of placed proteins, so that the map's labels stay "
            "specific; chosen without looking at the family check"
        ),
        "resolutions_tried": tried,
        "count": int(str(tried[str(chosen)]["groups"])),
    }
    return results[chosen], record


def _function_transfer(
    unit: np.ndarray, accessions: list[str], tables: Mapping[str, Table], release: str
) -> dict[str, object]:
    index = {a: i for i, a in enumerate(accessions)}
    codes = ", ".join(f"'{c}'" for c in evaluation.GROUND_TRUTH_CODES)
    rows = sql.rows(
        {"go": tables["go_annotations"]},
        f"select distinct accession, aspect, go_id from go where evidence_code in ({codes}) "  # noqa: S608
        "order by 1, 2, 3",
    )
    family_rows = sql.rows(
        {"cm": tables["comments"]}, "select accession, text from cm where type = 'similarity'"
    )
    families: dict[int, set[str]] = {}
    for accession, text in family_rows:
        if str(accession) in index:
            families.setdefault(index[str(accession)], set()).update(family_levels(str(text)))
    results: dict[str, object] = {}
    for aspect in ("molecular function", "biological process", "cellular component"):
        truth: dict[int, set[str]] = {}
        for accession, row_aspect, go_id in rows:
            if (
                row_aspect == aspect
                and str(accession) in index
                and go_id not in evaluation.EXCLUDED_TERMS
            ):
                truth.setdefault(index[str(accession)], set()).add(str(go_id))
        members = sorted(truth)
        sub = unit[members]
        truths = [truth[i] for i in members]
        neighbours, sims = evaluation.nearest(sub, TRANSFER_NEIGHBOURS)
        knn = evaluation.f_max(evaluation.neighbour_predictions(neighbours, sims, truths), truths)
        # Harder: neighbours may not share any UniProt family level with the protein.
        wide, wide_sims = evaluation.nearest(sub, 200)
        far_rows: list[list[int]] = []
        far_sims: list[list[float]] = []
        for i, (row, weights) in enumerate(zip(wide, wide_sims, strict=True)):
            own = families.get(members[i], set())
            keep = [
                (int(j), float(w))
                for j, w in zip(row, weights, strict=True)
                if not (own & families.get(members[int(j)], set()))
            ][:TRANSFER_NEIGHBOURS]
            far_rows.append([j for j, _ in keep])
            far_sims.append([w for _, w in keep])
        far_predictions = [
            evaluation.neighbour_predictions(np.array([r]), np.array([s]), truths)[0] if r else {}
            for r, s in zip(far_rows, far_sims, strict=True)
        ]
        far = evaluation.f_max(far_predictions, truths)
        naive = evaluation.f_max(evaluation.naive_predictions(truths), truths)
        results[aspect] = {
            "proteins": len(members),
            "distinct_terms": len({t for ts in truths for t in ts}),
            "neighbours": knn.as_dict(),
            "neighbours_no_shared_family": far.as_dict(),
            "naive": naive.as_dict(),
        }
        print(
            f"{aspect}: neighbours {knn.f_max:.3f}, no shared family {far.f_max:.3f}, "
            f"naive {naive.f_max:.3f} ({len(members)} proteins)",
            flush=True,
        )
    return {
        "protocol": (
            "Leave one out. For each GO aspect, the proteins with at least one ground-truth term "
            f"in it; each protein's terms are hidden and predicted from its {TRANSFER_NEIGHBOURS} "
            "nearest other such proteins by cosine similarity of the original vectors, each term "
            "scored by the similarity-weighted share of neighbours carrying it. Naive: every term "
            "scored by its frequency among the other proteins. Scored by CAFA's protein-centred "
            "F-max over thresholds 0.01 to 1.00."
        ),
        "ground_truth": (
            f"GO annotations in UniProt {release} with evidence EXP, IDA, IPI, IMP, IGI, IEP, TAS "
            "or IC (" + ", ".join(evaluation.GROUND_TRUTH_CODES) + "), any assigner, without "
            "GO:0005515 protein binding. Terms are not propagated to their ancestors: the GO "
            "ontology is not among this step's downloads, so a prediction of a parent of the "
            "true term counts as wrong. That makes every number here lower than CAFA's."
        ),
        "limits": (
            "Close relatives make neighbour transfer look better than a real prediction task: a "
            "paralogue's annotations often came from the same experiments. The no-shared-family "
            "column removes neighbours in any UniProt family the protein belongs to, as a partial "
            "control. This is a sanity check that the map's neighbourhoods carry biology, not a "
            "claim to predict function."
        ),
        "aspects": results,
    }


def similarity_map(cache: Path, today: date) -> int:
    started = time.monotonic()
    tables = _tables(cache, today)
    accessions, vectors, sha = _embedded(tables["proteins"], cache)
    exact = embeddings.exact_integers([vectors[a] for a in accessions])
    unit = evaluation.unit_rows(exact.astype(np.float64))
    compared: dict[str, dict[str, object]] = {}
    layouts: dict[str, np.ndarray] = {}
    for name, (description, run) in _layouts().items():
        began = time.monotonic()
        layout = run(unit)
        quality = evaluation.layout_quality(unit, layout)
        layouts[name] = layout
        compared[name] = {
            "description": description,
            **{k: round(v, 4) for k, v in quality.items()},
        }
        print(name, json.dumps(compared[name]), f"{time.monotonic() - began:.1f} s", flush=True)
    chosen = max(compared, key=lambda n: (_score(compared[n]), n))  # type: ignore[arg-type]
    print(f"chosen: {chosen}", flush=True)
    groups, group_record = _groups(unit, accessions)
    source = read_lock().artifact("uniprot_human_xml")
    transfer = _function_transfer(unit, accessions, tables, source.release)
    layout = layouts[chosen].astype(np.float32)
    table = build_table(
        PINNED_MAP,
        {
            "accession": accessions,
            "vector_sha256": [embeddings.vector_sha256(vectors[a]) for a in accessions],
            "x": [float(v) for v in layout[:, 0]],
            "y": [float(v) for v in layout[:, 1]],
            "group": groups,
        },
    )
    provenance = {
        "command": "python -m forge derive map",
        "proteins": len(accessions),
        "layout": {
            "chosen": chosen,
            "method": compared[chosen]["description"],
            "choice_rule": (
                "the layout with the highest mean of trustworthiness and continuity at 10 and "
                "50 neighbours, measured with cosine distance in the original space"
            ),
            "seed": SEED,
            "compared": compared,
        },
        "groups": group_record,
        "function_transfer": transfer,
        "libraries": {
            n: version(n) for n in ("numpy", "h5py", "scikit-learn", "umap-learn", "networkx")
        },
        "computed_on": _platform(),
    }
    print(f"map took {time.monotonic() - started:.1f} s")
    _pin(
        MAP_ID,
        "The similarity map: a two-dimensional position and a group for every embedded protein.",
        {embeddings.EMBEDDINGS_ARTIFACT: sha, "uniprot_human_xml": source.variant("full").sha256},
        provenance,
        MAP_FILE,
        encode_parquet(table),
    )
    return 0


def _model_name(accession: str) -> str:
    return f"AF-{accession}-F1-model_v6.cif"


def _offered(url: str) -> bool:
    """Whether AlphaFold DB serves this file; any answer but yes or no stops the command."""
    try:
        fetch.head(url)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return False
        raise
    return True


def choose_supplement(
    linked: Iterable[str],
    held: Set[str],
    kept: Mapping[str, SourceModel],
    offered: Callable[[str], bool],
) -> tuple[list[str], list[str], list[str]]:
    """The linked proteins the archive lacks: models already pinned, to fetch, and not offered."""
    lacking = sorted(set(linked) - held)
    keep = [a for a in lacking if a in kept]
    asked = {a: offered(MODEL_FOLDER + _model_name(a)) for a in lacking if a not in kept}
    return keep, [a for a, yes in asked.items() if yes], [a for a, yes in asked.items() if not yes]


def supplement(cache: Path, today: date) -> int:
    """Pin the models of linked proteins the archive lacks, fetching only the ones not yet held.

    AlphaFold DB's v6 files do not change, so a model pinned before is taken from the pinned
    snapshot, which holds its parsed fields whole, and its recorded file hash stays with it.
    """
    started = time.monotonic()
    rows = sql.rows(
        {"r": _tables(cache, today)["cross_references"]},
        "select distinct accession from r where database = 'AlphaFoldDB' order by accession",
    )
    archive_path, archive_sha = _download(ARCHIVE_ID, cache)
    with archive_path.open("rb") as stream:
        held = held_accessions(stream)
    previous = read_derived().artifact(SUPPLEMENT_ID)
    pins = previous.provenance["individual_models"]
    if not isinstance(pins, dict):
        raise BuildError([f"{SUPPLEMENT_ID} names no pins for its models"])
    kept = {m.accession: m for m in read_snapshot(resolve_derived(previous, "full"))}
    keep, wanted, missing = choose_supplement([str(r[0]) for r in rows], held, kept, _offered)
    models = {a: kept[a] for a in keep}
    individual: dict[str, object] = {a: pins[a] for a in keep}
    for accession in wanted:
        url = MODEL_FOLDER + _model_name(accession)
        got = fetch.fetch_unpinned(url, cache / "downloads" / "incoming" / _model_name(accession))
        path = got.path.replace(cache / "downloads" / got.sha256)
        individual[accession] = {"bytes": got.bytes, "sha256": got.sha256, "url": url}
        models[accession] = read_whole_model(path, accession)
    with TemporaryDirectory(dir=cache) as folder:
        snapshot = Path(folder) / "supplement.xz"
        write_snapshot(snapshot, (models[a] for a in sorted(models)))
        data = snapshot.read_bytes()
    dropped = sorted(set(kept) - set(models))
    print(
        f"{len(keep)} models kept, {len(wanted)} fetched, {len(dropped)} dropped "
        f"{dropped[:5]}, {len(missing)} not offered {missing[:5]}; "
        f"{time.monotonic() - started:.1f} s"
    )
    _pin(
        SUPPLEMENT_ID,
        previous.description,
        {
            ARCHIVE_ID: archive_sha,
            "uniprot_human_xml": read_lock().artifact("uniprot_human_xml").variant("full").sha256,
        },
        {
            "checked": today.isoformat(),
            "command": "python -m forge derive supplement",
            "individual_models": dict(sorted(individual.items())),
            "method": (
                "Take each reviewed protein that UniProt links to AlphaFold DB and the human "
                "archive lacks. Keep the fields of a v6 model pinned before; ask AlphaFold DB for "
                "the others, pin the hash of each file it serves and read it with the archive's "
                "ModelCIF parser. Rebuild from the files: python -m forge.structures.supplement."
            ),
            "unavailable": {a: 404 for a in missing},
        },
        previous.variant("full").path,
        data,
    )
    return 0


def cut_sample_map(accessions: set[str]) -> None:
    """Pin the sample variant of the map: the full map's rows for the sample accessions."""
    derived = read_derived()
    artifact = derived.artifact(MAP_ID)
    full = FORGE_ROOT / artifact.variant("full").path
    table = decode_parquet(full.read_bytes(), PINNED_MAP)
    keep = [i for i, a in enumerate(table.column("accession")) if str(a) in accessions]
    columns = {n: [table.column(n)[i] for i in keep] for n in PINNED_MAP.column_names}
    data = encode_parquet(build_table(PINNED_MAP, columns))
    relative = "derived/similarity-map.sample.parquet"
    (FORGE_ROOT / relative).write_bytes(data)
    variant = DerivedVariant(relative, len(data), hashlib.sha256(data).hexdigest())
    projection_artifact = derived.artifact(PROJECTION_ID)
    updated = {
        **derived.artifacts,
        MAP_ID: replace(artifact, variants={**artifact.variants, "sample": variant}),
        PROJECTION_ID: replace(
            projection_artifact,
            variants={
                **projection_artifact.variants,
                "sample": projection_artifact.variant("full"),
            },
        ),
    }
    DEFAULT_DERIVED.write_text(format_derived(DerivedLock(updated)), encoding="utf-8")
    print(f"{relative}: {len(keep)} rows, {len(data)} bytes, SHA-256 {variant.sha256}")
