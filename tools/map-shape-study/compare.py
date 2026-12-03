"""Compare fixed-size reductions in a systematic subset and the three study proteins."""

import argparse
import heapq
import json
from fractions import Fraction
from pathlib import Path
from typing import Any

import numpy as np

from prepare import RESIDUE, Array, verified


def farthest_indices(q: Array, count: int) -> Array:
    last = len(q) - 1
    chosen = [0, last]
    heap: list[tuple[Fraction, int, int, int]] = []

    def push(left: int, right: int) -> None:
        if right <= left + 1:
            return
        v = q[left + 1 : right] - q[left]
        edge = q[right] - q[left]
        span = int(edge @ edge)
        proj = v @ edge
        d = (v * v).sum(axis=1)
        if span:
            numer = np.where(
                proj <= 0,
                d * span,
                np.where(
                    proj >= span, (d - 2 * proj + span) * span, d * span - proj * proj
                ),
            )
        else:
            numer = d
        candidate = int(np.argmax(numer))
        index = left + 1 + candidate
        heapq.heappush(
            heap, (-Fraction(int(numer[candidate]), span or 1), index, left, right)
        )

    push(0, last)
    while heap and len(chosen) < count:
        _, split, a, b = heapq.heappop(heap)
        chosen.append(split)
        push(a, split)
        push(split, b)
    return np.array(sorted(chosen) + [last] * (count - len(chosen)))


def projected_error(coords: Array, q: Array, indices: Array) -> tuple[float, float]:
    pos = np.arange(len(coords))
    base = (np.searchsorted(indices, pos, side="right") - 1).clip(0, len(indices) - 2)
    start = q[indices[base], :2].astype(float)
    edge = q[indices[base + 1], :2] - start
    delta = coords[:, :2] - start
    denom = (edge * edge).sum(axis=1)
    t = ((edge * delta).sum(axis=1) / np.where(denom, denom, 1)).clip(0, 1)
    error = np.linalg.norm(delta - t[:, None] * edge, axis=1) * 16 / 127
    return float(np.sqrt(np.mean(error**2))), float(np.max(error))


def compare(folder: Path, out: Path) -> None:
    files = json.loads((folder / "manifest.json").read_bytes())["files"]
    study = json.loads((out / "summary.json").read_bytes())["study_rows"]
    eligible = np.fromfile(out / "rows.bin", "<u2")
    chosen = set(eligible[np.linspace(0, len(eligible) - 1, 128, dtype=int)]) | set(
        study.values()
    )
    records = {
        key: [] for key in ("uniform32", "adaptive32", "uniform64", "adaptive64")
    }
    named: dict[str, dict[str, Any]] = {}
    pack = verified(folder, files["backbones"])
    for i in sorted(chosen):
        group = json.loads(verified(folder, files[f"structure-{i // 256}"]))
        (m,) = group["rows"][i % 256]["models"]
        xyz = np.frombuffer(pack[m["offset"] : m["offset"] + m["bytes"]], RESIDUE)[
            "xyz"
        ].astype(np.int64)
        lo, hi = xyz.min(axis=0), xyz.max(axis=0)
        span = int(max(hi - lo))
        num = (2 * xyz - lo - hi) * 127
        q = np.sign(num) * ((2 * np.abs(num) + span) // (2 * span))
        for k in (32, 64):
            for method, indices in (
                ("uniform", np.arange(k) * (len(xyz) - 1) // (k - 1)),
                ("adaptive", farthest_indices(q, k)),
            ):
                key = method + str(k)
                err = projected_error(num / span, q, indices)
                records[key].append(err)
                for name, row in study.items():
                    if i == row:
                        named.setdefault(name, {})[key] = err
    result = {
        "count": len(chosen),
        "xy_percentiles_50_95_99_rms_and_max_px": {
            key: np.percentile(v, (50, 95, 99), axis=0).tolist()
            for key, v in records.items()
        },
        "examples": named,
    }
    (out / "comparison.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("release", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    compare(args.release, args.out)
