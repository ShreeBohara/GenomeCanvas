"""Measure source-to-chord error and write disposable WebGL inputs for the spike."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

Array = NDArray[Any]
RESIDUE = np.dtype([("xyz", "<i4", (3,)), ("confidence", "<u2")])


def verified(folder: Path, entry: dict[str, Any]) -> bytes:
    content = (folder / entry["path"]).read_bytes()
    if (
        len(content) != entry["bytes"]
        or hashlib.sha256(content).hexdigest() != entry["sha256"]
    ):
        raise ValueError(f"Corrupt input: {entry['path']}")
    return content


def reduce(xyz: Array, count: int) -> tuple[bytes, float, float]:
    """Project each source vertex onto its own reduced chord, in 3D."""
    lo, hi = xyz.min(axis=0), xyz.max(axis=0)
    span = int((hi - lo).max())
    if not span:
        raise ValueError("Degenerate source model")
    indices = np.arange(count) * (len(xyz) - 1) // (count - 1)
    # A single scale keeps aspect ratio; use integer nearest, halves away from zero.
    num = (2 * xyz[indices] - lo - hi) * 127
    q = np.sign(num) * ((2 * np.abs(num) + span) // (2 * span))
    reduced = (q / 127 * span + lo + hi) * 0.5
    source = np.arange(len(xyz))
    left = np.clip(np.searchsorted(indices, source, side="right") - 1, 0, count - 2)
    a = reduced[left]
    delta = reduced[left + 1] - a
    denom = (delta * delta).sum(axis=1)
    frac = ((xyz - a) * delta).sum(axis=1) / np.where(denom == 0, 1, denom)
    diff = xyz - a - np.clip(frac, 0, 1)[:, None] * delta
    dist_sq = (diff * diff).sum(axis=1) * (32 / span) ** 2
    return (
        q.astype("i1").tobytes(),
        float(np.sqrt(dist_sq.mean())),
        float(np.sqrt(dist_sq.max())),
    )


def prepare(folder: Path, out: Path) -> None:
    out.mkdir(exist_ok=True, parents=True)
    manifest = (folder / "manifest.json").read_bytes()
    m = json.loads(manifest)
    files = m["files"]
    points = verified(folder, files["points"])
    n = m["row_count"]
    coords = np.frombuffer(points, "<f4", count=2 * n, offset=16).reshape(2, n).T
    proteins = json.loads(verified(folder, files["proteins"]))["rows"]
    pack = verified(folder, files["backbones"])
    rows = [
        r
        for i in range((n + 255) // 256)
        for r in json.loads(verified(folder, files[f"structure-{i}"]))["rows"]
    ]
    placed = np.flatnonzero(np.isfinite(coords).all(axis=1))
    eligible = [int(i) for i in placed if rows[i]["status"] == "single"]
    (out / "points.bin").write_bytes(points)
    (out / "rows.bin").write_bytes(np.array(eligible, dtype="<u2").tobytes())
    report: dict[str, Any] = {
        "edition": hashlib.sha256(manifest).hexdigest(),
        "eligible": len(eligible),
        "placed": len(placed),
        "levels": {},
    }
    study_rows = {
        p["gene_symbol"]: i
        for i, p in enumerate(proteins)
        if p["gene_symbol"] in ("TP53", "RELA", "RELB")
    }
    for k in (32, 64):
        blob = bytearray()
        errors = []
        examples = {}
        for i in eligible:
            (model,) = rows[i]["models"]
            start = model["offset"]
            rec = pack[start : start + model["bytes"]]
            if (
                rows[i]["accession"] != proteins[i]["accession"]
                or hashlib.sha256(rec).hexdigest() != model["sha256"]
            ):
                raise ValueError("Model identity or digest mismatch")
            xyz = np.frombuffer(rec, RESIDUE)["xyz"].astype(np.int64)
            reduced, rms, worst = reduce(xyz, k)
            blob.extend(reduced)
            errors.append((rms, worst))
            if proteins[i]["gene_symbol"] in study_rows:
                examples[proteins[i]["gene_symbol"]] = [rms, worst]
        (out / f"xyz{k}.bin").write_bytes(blob)
        row_ids = (out / "rows.bin").read_bytes()
        report["levels"][k] = {
            "xyz_bytes": len(blob),
            "row_bytes": len(row_ids),
            "gzip9_bytes": len(gzip.compress(row_ids + blob, compresslevel=9, mtime=0)),
            "percentiles_50_95_99_max_per_chain_rms_and_max_px": np.percentile(
                errors, (50, 95, 99, 100), axis=0
            ).tolist(),
            "examples": examples,
        }
    report["study_rows"] = study_rows
    (out / "summary.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("release", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    prepare(args.release, args.out)
