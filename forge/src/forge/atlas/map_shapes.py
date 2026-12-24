"""Build range-addressed spatial tiles from verified source-frame backbones and map points."""

from __future__ import annotations

import hashlib
import heapq
import json
import math
import struct
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from fractions import Fraction

from forge.structures.release import BLOCK_SIZE

TILE_ROWS = 64
DETAILS = (32, 64)
DIRECTORY_FORMAT = "map-shape-directory/1"
PACK_FORMAT = "map-shapes/1"
SOURCE = struct.Struct("<iiiH")
HEADER = struct.Struct("<4sHHIII32s32s")
TILE = struct.Struct("<Hffff")
ROW = struct.Struct("<II")
RANGE = struct.Struct("<II32s")

type Point = tuple[int, int, int]


def _quantize(value: int, low: int, high: int, span: int) -> int:
    if span == 0:
        return 0
    numerator = (2 * value - high - low) * 127
    rounded = (2 * abs(numerator) + span) // (2 * span)
    return -rounded if numerator < 0 else rounded


def _candidate(points: list[Point], start: int, end: int) -> tuple[Fraction, int, int, int] | None:
    if end - start < 2:
        return None
    x, y, z = points[start]
    bx, by, bz = points[end]
    dx, dy, dz = bx - x, by - y, bz - z
    length = dx * dx + dy * dy + dz * dz
    denominator = max(1, length)
    best, split = -1, start + 1
    for i in range(start + 1, end):
        px, py, pz = points[i]
        ax, ay, az = px - x, py - y, pz - z
        projection = ax * dx + ay * dy + az * dz
        squared = ax * ax + ay * ay + az * az
        if projection <= 0:
            score = squared * denominator
        elif projection >= length:
            score = ((px - bx) ** 2 + (py - by) ** 2 + (pz - bz) ** 2) * denominator
        else:
            score = squared * length - projection * projection
        if score > best:
            best, split = score, i
    # The heap takes the greatest exact squared distance, then the earliest residue.
    return -Fraction(best, denominator), split, start, end


def reduce_trace(record: bytes) -> tuple[bytes, bytes]:
    if not record or len(record) % SOURCE.size:
        raise ValueError("incomplete map-shape backbone")
    source = [(x, y, z) for x, y, z, _ in SOURCE.iter_unpack(record)]
    extrema = [(min(axis), max(axis)) for axis in zip(*source, strict=True)]
    span = max(high - low for low, high in extrema)
    xbounds, ybounds, zbounds = extrema
    points = [
        (_quantize(x, *xbounds, span), _quantize(y, *ybounds, span), _quantize(z, *zbounds, span))
        for x, y, z in source
    ]
    last = len(points) - 1
    kept = {0, last}
    first = _candidate(points, 0, last)
    heap = [first] if first is not None else []
    levels = []
    for budget in DETAILS:
        while len(kept) < min(budget, len(points)):
            _, split, start, end = heapq.heappop(heap)
            kept.add(split)
            for left, right in ((start, split), (split, end)):
                candidate = _candidate(points, left, right)
                if candidate is not None:
                    heapq.heappush(heap, candidate)
        levels.append(bytes(c & 255 for i in sorted(kept) for c in points[i]))
    return levels[0], levels[1]


@dataclass(frozen=True, slots=True)
class _Shape:
    row: int
    x: float
    y: float
    residues: int
    traces: tuple[bytes, bytes]


def _tiles(shapes: list[_Shape], depth: int = 0) -> Iterator[list[_Shape]]:
    if not shapes:
        return
    if len(shapes) <= TILE_ROWS:
        yield sorted(shapes, key=lambda s: s.row)
        return
    shapes.sort(key=lambda s: (s.x if depth % 2 == 0 else s.y, s.row))
    mid = len(shapes) // 2
    yield from _tiles(shapes[:mid], depth + 1)
    yield from _tiles(shapes[mid:], depth + 1)


def map_shape_files(
    points: bytes, accessions: Sequence[str], blocks: Sequence[bytes], backbones: bytes
) -> Iterator[tuple[str, bytes, str, str]]:
    """Read the same point bytes and checked structure index emitted for this edition."""
    shapes = []
    count = len(accessions)
    row = 0
    if len(points) != 16 + 9 * count or struct.unpack_from("<I", points, 8)[0] != count:
        raise ValueError("map points and structure rows disagree")
    for data in blocks:
        block = json.loads(data)
        if block["first_row"] != row or len(block["rows"]) != min(BLOCK_SIZE, count - row):
            raise ValueError("misaligned map-shape structure block")
        for record in block["rows"]:
            if record["accession"] != accessions[row]:
                raise ValueError("misaligned map-shape accession")
            status, models = record["status"], record["models"]
            if not (
                (status == "missing" and len(models) == 0)
                or (status == "fragments" and len(models) >= 2)
                or (status == "single" and len(models) == 1)
            ):
                raise ValueError("map-shape model count disagrees with coverage")
            x = struct.unpack_from("<f", points, 16 + 4 * row)[0]
            y = struct.unpack_from("<f", points, 16 + (count + row) * 4)[0]
            if math.isfinite(x) != math.isfinite(y) or math.isinf(x) or math.isinf(y):
                raise ValueError("invalid map-shape position")
            if status == "single" and math.isfinite(x):
                model = models[0]
                start, size = model["offset"], model["bytes"]
                trace = backbones[start : start + size]
                residues = model["end"]
                if (
                    model["fragment"] != 1
                    or model["start"] != 1
                    or start < 0
                    or residues < 1
                    or size != residues * SOURCE.size
                    or len(trace) != size
                    or hashlib.sha256(trace).hexdigest() != model["sha256"]
                ):
                    raise ValueError("unverified map-shape model")
                shapes.append(_Shape(row, x, y, residues, reduce_trace(trace)))
            row += 1
    if row != count:
        raise ValueError("incomplete map-shape coverage")

    tiles = list(_tiles(shapes))
    directory = bytearray()
    pack = bytearray()
    for tile in tiles:
        xs = [s.x for s in tile]
        ys = [s.y for s in tile]
        directory.extend(TILE.pack(len(tile), min(xs), min(ys), max(xs), max(ys)))
        for shape in tile:
            directory.extend(ROW.pack(shape.row, shape.residues))
        for level in range(len(DETAILS)):
            body = b"".join(struct.pack("<I", s.row) + s.traces[level] for s in tile)
            directory.extend(RANGE.pack(len(pack), len(body), hashlib.sha256(body).digest()))
            pack.extend(body)
    header = HEADER.pack(
        b"GCSD",
        1,
        HEADER.size,
        count,
        len(shapes),
        len(tiles),
        hashlib.sha256(points).digest(),
        hashlib.sha256(pack).digest(),
    )
    yield "shape-directory", header + directory, "bin", DIRECTORY_FORMAT
    yield "shape-pack", bytes(pack), "bin", PACK_FORMAT
