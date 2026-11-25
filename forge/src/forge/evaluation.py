"""Measurements of the similarity map, run by `python -m forge derive`, never by a build.

- neighbour recall of the compact vectors against exact cosine neighbours;
- trustworthiness, continuity and neighbour preservation of a two-dimensional layout;
- function transfer: GO terms predicted from embedding neighbours, scored by F-max.

Every function here computes on values; reading and writing files is in `forge.derive`.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

import numpy as np
import numpy.typing as npt

FloatMatrix = npt.NDArray[np.float64]
IndexMatrix = npt.NDArray[np.int64]

# CAFA's experimental evidence (EXP, IDA, IPI, IMP, IGI, IEP) plus TAS and IC, as ECO codes.
GROUND_TRUTH_CODES: Final = {
    "ECO:0000269": "EXP",
    "ECO:0000314": "IDA",
    "ECO:0000353": "IPI",
    "ECO:0000315": "IMP",
    "ECO:0000316": "IGI",
    "ECO:0000270": "IEP",
    "ECO:0000304": "TAS",
    "ECO:0000305": "IC",
}
# CAFA leaves "protein binding" out: nearly every protein has it through IPI.
EXCLUDED_TERMS: Final = frozenset({"GO:0005515"})
THRESHOLDS: Final = tuple(round(0.01 * i, 2) for i in range(1, 101))


def unit_rows(matrix: npt.NDArray[np.floating]) -> FloatMatrix:
    values = np.asarray(matrix, dtype=np.float64)
    norms: FloatMatrix = np.linalg.norm(values, axis=1, keepdims=True)
    result: FloatMatrix = values / norms
    return result


def nearest(
    unit: FloatMatrix, k: int, pool: npt.NDArray[np.bool_] | None = None, chunk: int = 1024
) -> tuple[IndexMatrix, FloatMatrix]:
    """Each row's k most cosine-similar other rows (from `pool` if given); ties by row number."""
    n = len(unit)
    out = np.empty((n, k), dtype=np.int64)
    sims = np.empty((n, k), dtype=np.float64)
    for start in range(0, n, chunk):
        block = unit[start : start + chunk] @ unit.T
        rows = np.arange(block.shape[0])
        block[rows, start + rows] = -np.inf
        if pool is not None:
            block[:, ~pool] = -np.inf
        part = np.argpartition(-block, k, axis=1)[:, : k + 1]
        part_sims = np.take_along_axis(block, part, 1)
        order = np.lexsort((part, -part_sims), axis=1)[:, :k]
        out[start : start + chunk] = np.take_along_axis(part, order, 1)
        sims[start : start + chunk] = np.take_along_axis(part_sims, order, 1)
    return out, sims


def recall_at_k(truth: IndexMatrix, found: IndexMatrix) -> float:
    """Mean fraction of each row's true neighbours that are among its found neighbours."""
    hits = (np.sort(truth, axis=1)[:, :, None] == found[:, None, :]).any(axis=2)
    return float(hits.sum() / truth.size)


def layout_quality(
    unit: FloatMatrix,
    layout: npt.NDArray[np.floating],
    ks: Sequence[int] = (10, 50),
    chunk: int = 512,
) -> dict[str, float]:
    """Trustworthiness, continuity and k-nearest-neighbour preservation at each k.

    Trustworthiness (Venna and Kaski) penalises points that are near on the map
    but far in the original space, continuity the reverse; both are 1 for a
    perfect map. Distances: cosine in the original space, Euclidean on the map.
    """
    n = len(unit)
    flat = np.asarray(layout, dtype=np.float64)
    squares = (flat**2).sum(axis=1)
    trust = dict.fromkeys(ks, 0.0)
    cont = dict.fromkeys(ks, 0.0)
    kept = dict.fromkeys(ks, 0)
    ranks = np.arange(n)
    for start in range(0, n, chunk):
        end = min(n, start + chunk)
        rows = np.arange(end - start)
        high = 1.0 - unit[start:end] @ unit.T
        low = squares[start:end, None] + squares[None, :] - 2.0 * flat[start:end] @ flat.T
        high[rows, start + rows] = np.inf
        low[rows, start + rows] = np.inf
        order_high = np.argsort(high, axis=1, kind="stable")
        order_low = np.argsort(low, axis=1, kind="stable")
        rank_high = np.empty_like(order_high)
        rank_low = np.empty_like(order_low)
        np.put_along_axis(rank_high, order_high, np.broadcast_to(ranks, order_high.shape), 1)
        np.put_along_axis(rank_low, order_low, np.broadcast_to(ranks, order_low.shape), 1)
        for k in ks:
            high_rank_of_low = np.take_along_axis(rank_high, order_low[:, :k], 1) + 1
            low_rank_of_high = np.take_along_axis(rank_low, order_high[:, :k], 1) + 1
            trust[k] += float(np.clip(high_rank_of_low - k, 0, None).sum())
            cont[k] += float(np.clip(low_rank_of_high - k, 0, None).sum())
            kept[k] += int((high_rank_of_low <= k).sum())
    result: dict[str, float] = {}
    for k in ks:
        scale = 2.0 / (n * k * (2 * n - 3 * k - 1))
        result[f"trustworthiness_at_{k}"] = 1.0 - scale * trust[k]
        result[f"continuity_at_{k}"] = 1.0 - scale * cont[k]
        result[f"neighbours_kept_at_{k}"] = kept[k] / (n * k)
    return result


@dataclass(frozen=True, slots=True)
class FMax:
    f_max: float
    threshold: float
    precision: float
    recall: float
    coverage: float
    proteins: int

    def as_dict(self) -> dict[str, float | int]:
        return {
            "f_max": round(self.f_max, 4),
            "threshold": self.threshold,
            "precision": round(self.precision, 4),
            "recall": round(self.recall, 4),
            "coverage": round(self.coverage, 4),
            "proteins": self.proteins,
        }


def f_max(predictions: Sequence[Mapping[str, float]], truths: Sequence[set[str]]) -> FMax:
    """CAFA's protein-centred F-max.

    At threshold t, precision is averaged over proteins with at least one term
    scored t or more, recall over every protein; F is their harmonic mean, and
    F-max is the best F over thresholds 0.01 to 1.00.
    """
    n = len(truths)
    thresholds = np.array(THRESHOLDS)
    predicted = np.zeros(len(thresholds))
    correct = np.zeros(len(thresholds))
    precision_sum = np.zeros(len(thresholds))
    recall_sum = np.zeros(len(thresholds))
    for scores, truth in zip(predictions, truths, strict=True):
        if not scores:
            continue
        values = np.array(sorted(scores.values(), reverse=True))
        hits = np.array(
            [scores_term in truth for scores_term in sorted(scores, key=lambda t: -scores[t])]
        )
        cumulative = np.cumsum(hits)
        counts = np.searchsorted(-values, -thresholds, side="right")
        has = counts > 0
        tp = np.where(has, cumulative[np.maximum(counts - 1, 0)], 0)
        predicted += has
        correct += tp
        precision_sum += np.where(has, tp / np.maximum(counts, 1), 0.0)
        recall_sum += tp / len(truth)
    precision = np.where(predicted > 0, precision_sum / np.maximum(predicted, 1), 0.0)
    recall = recall_sum / n
    f = np.where(
        precision + recall > 0, 2 * precision * recall / np.maximum(precision + recall, 1e-300), 0.0
    )
    best = int(np.argmax(f))
    return FMax(
        f_max=float(f[best]),
        threshold=float(thresholds[best]),
        precision=float(precision[best]),
        recall=float(recall[best]),
        coverage=float(predicted[best] / n),
        proteins=n,
    )


def neighbour_predictions(
    neighbours: IndexMatrix, similarities: FloatMatrix, truths: Sequence[set[str]]
) -> list[dict[str, float]]:
    """Score each term by the similarity-weighted share of a protein's neighbours that carry it."""
    out: list[dict[str, float]] = []
    for row, sims in zip(neighbours, similarities, strict=True):
        weights = np.clip(sims, 0.0, None)
        total = float(weights.sum())
        scores: dict[str, float] = {}
        if total > 0:
            for j, w in zip(row, weights, strict=True):
                for term in truths[int(j)]:
                    scores[term] = scores.get(term, 0.0) + float(w) / total
        out.append(scores)
    return out


def naive_predictions(truths: Sequence[set[str]]) -> list[dict[str, float]]:
    """Every protein gets every term scored by its frequency among the other proteins."""
    n = len(truths)
    counts: dict[str, int] = {}
    for truth in truths:
        for term in truth:
            counts[term] = counts.get(term, 0) + 1
    common = {t: c for t, c in counts.items() if (c - 1) / (n - 1) >= THRESHOLDS[0]}
    return [
        {t: (c - (1 if t in truth else 0)) / (n - 1) for t, c in common.items()} for truth in truths
    ]
