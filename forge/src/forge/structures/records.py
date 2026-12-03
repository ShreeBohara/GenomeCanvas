"""Summarise an original model and encode its exact coordinates and confidence."""

from __future__ import annotations

import hashlib
from math import isqrt

import numpy as np
import numpy.typing as npt

from forge.structures.inputs import SourceModel

RECORD = np.dtype([("xyz", "<i4", (3,)), ("plddt", "<u2")])


def pack(xyz: npt.NDArray[np.int32], scores: npt.NDArray[np.int32]) -> bytes:
    record = np.empty(len(scores), dtype=RECORD)
    record["xyz"], record["plddt"] = xyz, scores
    return record.tobytes()


def measure(model: SourceModel) -> tuple[dict[str, object], bytes]:
    scores = model.plddt_centi
    xyz = model.ca_milli
    n = len(model.sequence)
    if (
        xyz.shape != (n, 3)
        or scores.shape != (n,)
        or n == 0
        or xyz.dtype != np.int32
        or scores.dtype != np.int32
        or len(model.secondary) != n
        or set(model.secondary) - set("HEC")
    ):
        raise ValueError(f"{model.accession}: invalid per-residue data")
    total = int(scores.sum(dtype=np.int64))
    if (
        int(scores.min()) < 0
        or int(scores.max()) > 10000
        or not 0 <= model.global_plddt_centi <= 10000
        or abs(total - model.global_plddt_centi * n) > n
    ):
        raise ValueError(f"{model.accession}: invalid confidence or source mean")
    xyz64 = xyz.astype(np.int64)
    # Validate the bound for exact reductions, even for a corrupt int32 input.
    largest = int(np.abs(xyz64).max())
    if max(12, 3 * n) * largest**2 >= 2**63:
        raise ValueError(f"{model.accession}: positions outside exact geometry range")
    steps = np.diff(xyz64, axis=0)
    distances = (steps * steps).sum(axis=1)
    if np.any(distances == 0):
        raise ValueError(f"{model.accession}: consecutive C-alpha atoms coincide")
    scatter = n * int((xyz64 * xyz64).sum()) - sum(int(v) ** 2 for v in xyz64.sum(axis=0))
    floor = isqrt(scatter) // n
    radius = floor + (4 * scatter >= (2 * floor + 1) ** 2 * n * n)
    high = int((scores > 9000).sum())
    confident_or_higher = int((scores >= 7000).sum())
    low_or_higher = int((scores >= 5000).sum())
    unusual = np.flatnonzero((distances < 2800**2) | (distances > 4500**2))
    if len(distances) >= 3 and len(unusual) == len(distances):
        raise ValueError(f"{model.accession}: every consecutive C-alpha step has an unusual length")
    record = pack(xyz, scores)
    return {
        "mean_plddt": total / (100 * n),
        "source_plddt_centi": model.global_plddt_centi,
        "confidence_counts": [
            high,
            confident_or_higher - high,
            low_or_higher - confident_or_higher,
            n - low_or_higher,
        ],
        "secondary_counts": [model.secondary.count(state) for state in "HEC"],
        "radius_of_gyration_milli": radius,
        "shortest_step_squared": int(distances.min()) if len(distances) else None,
        "longest_step_squared": int(distances.max()) if len(distances) else None,
        "unusual_steps": (unusual + model.align_begin).tolist(),
        "sha256": hashlib.sha256(record).hexdigest(),
    }, record
