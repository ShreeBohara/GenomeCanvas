"""Independently compare both delivered map outlines against every deposited backbone."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

Array = NDArray[Any]


def checked(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def locate_vertices(source: Array, trace: Array) -> Array:
    """Match vertices monotonically, including both termini, even for repeated coordinates."""
    checked(np.array_equal(trace[0], source[0]), "first residue differs")
    checked(np.array_equal(trace[-1], source[-1]), "last residue differs")
    indices = [0]
    cursor = 1
    for vertex in trace[1:-1]:
        match = np.flatnonzero(np.all(source[cursor:-1] == vertex, axis=1))
        checked(len(match) > 0, "vertex missing from source in sequence order")
        cursor += int(match[0]) + 1
        indices.append(cursor - 1)
    if len(trace) > 1:
        indices.append(len(source) - 1)
    return np.array(indices)


def projection_error(xyz: Array, quantized: Array, extent: int) -> float:
    """Worst screen distance to the corresponding finite segment at a 32-pixel glyph extent."""
    bounds = xyz.min(axis=0) + xyz.max(axis=0)
    centred = (2 * xyz - bounds) * 127
    source = np.sign(centred) * ((abs(centred) * 2 + extent) // (2 * extent))
    indices = locate_vertices(source, quantized)
    if len(indices) < 2:
        return 0.0
    segments = np.clip(
        np.searchsorted(indices, np.arange(len(xyz)), side="right") - 1,
        0,
        len(indices) - 2,
    )
    xy = centred[:, :2] / extent
    start = quantized[segments, :2].astype(float)
    edges = quantized[segments + 1, :2] - start
    offsets = xy - start
    squared_lengths = np.sum(edges * edges, axis=1)
    t = np.sum(edges * offsets, axis=1) / np.where(
        squared_lengths > 0, squared_lengths, 1
    )
    residual = offsets - np.clip(t, 0, 1)[:, None] * edges
    return float(np.sqrt(np.sum(residual * residual, axis=1).max()) * 16 / 127)


def audit(folder: Path) -> None:
    manifest = json.loads((folder / "manifest.json").read_bytes())
    n = manifest["row_count"]

    def file(key: str) -> bytes:
        entry = manifest["files"][key]
        data = (folder / entry["path"]).read_bytes()
        checked(
            len(data) == entry["bytes"]
            and hashlib.sha256(data).hexdigest() == entry["sha256"],
            key,
        )
        return data

    points = file("points")
    xy = np.frombuffer(points, "<f4", count=2 * n, offset=16).reshape(2, n)
    records = [
        r
        for i in range(math.ceil(n / 256))
        for r in json.loads(file(f"structure-{i}"))["rows"]
    ]
    names = json.loads(file("proteins"))["rows"]
    checked(len(records) == n == len(names), "release coverage")
    eligible = {
        i
        for i, r in enumerate(records)
        if r["status"] == "single" and np.isfinite(xy[:, i]).all()
    }
    raw = file("backbones")
    pack = file("shape-pack")
    directory = file("shape-directory")
    magic, version, cursor, total, count, tiles = struct.unpack_from(
        "<4sHHIII", directory
    )
    checked(
        (magic, version, cursor, total, count) == (b"GCSD", 1, 84, n, len(eligible)),
        "directory header",
    )
    checked(
        directory[20:84]
        == hashlib.sha256(points).digest() + hashlib.sha256(pack).digest(),
        "directory bindings",
    )
    seen: set[int] = set()
    errors: dict[int, list[float]] = {32: [], 64: []}
    end_of_pack = 0
    for _ in range(tiles):
        size, *bounds = struct.unpack_from("<Hffff", directory, cursor)
        cursor += 18
        rows = list(struct.iter_unpack("<II", directory[cursor : cursor + size * 8]))
        cursor += size * 8
        indices = [row for row, _ in rows]
        checked(
            1 <= size <= 64
            and indices == sorted(set(indices))
            and not seen.intersection(indices),
            "tile rows",
        )
        checked(set(indices) <= eligible, "unplaced, missing or fragmented row")
        coords = xy[:, indices]
        checked(bounds == [*coords.min(axis=1), *coords.max(axis=1)], "tile bounds")
        seen.update(indices)
        coarse: dict[int, Array] = {}
        for detail in (32, 64):
            start, length, digest = struct.unpack_from("<II32s", directory, cursor)
            cursor += 40
            body = pack[start : start + length]
            checked(
                start == end_of_pack
                and len(body) == length
                and hashlib.sha256(body).digest() == digest,
                "range",
            )
            end_of_pack += length
            at = 0
            for row, residues in rows:
                record = records[row]
                (model,) = record["models"]
                checked(
                    record["accession"] == names[row]["accession"]
                    and residues == model["end"],
                    "source identity",
                )
                checked(
                    struct.unpack_from("<I", body, at)[0] == row, "range row identity"
                )
                coords_count = min(residues, detail) * 3
                trace = np.frombuffer(body, "i1", coords_count, at + 4).reshape(-1, 3)
                at += 4 + coords_count
                data = raw[model["offset"] : model["offset"] + model["bytes"]]
                checked(
                    hashlib.sha256(data).hexdigest() == model["sha256"],
                    "source range digest",
                )
                source = np.ndarray(
                    (residues, 3), dtype="<i4", buffer=data, strides=(14, 4)
                ).astype(np.int64)
                errors[detail].append(
                    projection_error(
                        source, trace, max(1, int(np.ptp(source, axis=0).max()))
                    )
                )
                if detail == 32:
                    coarse[row] = trace
                else:
                    locate_vertices(trace, coarse[row])
            checked(at == length, "unclaimed tile bytes")
    checked(
        seen == eligible and cursor == len(directory) and end_of_pack == len(pack),
        "incomplete coverage",
    )
    print(
        "Mapped by model status:",
        dict(
            Counter(
                records[i]["status"] for i in range(n) if np.isfinite(xy[:, i]).all()
            )
        ),
    )
    print(
        f"{len(seen)} placed single models in {tiles} tiles; every vertex and endpoint matches both levels."
    )
    for level, values in errors.items():
        print(
            f"{level} vertices, worst XY error per chain at 32 px (median, p95, max):",
            np.round(np.percentile(values, [50, 95, 100]), 3),
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edition", type=Path)
    audit(parser.parse_args().edition)
