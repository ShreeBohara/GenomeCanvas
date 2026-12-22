"""Count, for every group name on the map, how many of the 25 nearest proteins are its own.

Reads only the files a reader gets, and shares no code with the rule that chose the places.
Reads editions from before that rule too, whose names stood on the mean of the members.
"""

import argparse
import heapq
import json
import math
import struct
from pathlib import Path

NEAREST = 25
MAJORITY = 13


def read(atlas: Path) -> list[tuple[str, int, int, int]]:
    """Name, group size, own proteins among the nearest, and how many were counted."""
    files = json.loads((atlas / "manifest.json").read_text())["files"]
    points = (atlas / files["points"]["path"]).read_bytes()
    count = struct.unpack_from("<I", points, 8)[0]
    xs = struct.unpack_from(f"<{count}f", points, 16)
    ys = struct.unpack_from(f"<{count}f", points, 16 + 4 * count)
    proteins = json.loads((atlas / files["proteins"]["path"]).read_text())["rows"]
    groups = json.loads((atlas / files["groups"]["path"]).read_text())["groups"]
    placed = [(x, y, p["group"]) for x, y, p in zip(xs, ys, proteins, strict=True) if x == x]
    rows = []
    for group in groups:
        if group["label"] is None:
            continue
        x, y = group["place"]["at"] if "place" in group else group["centre"]
        near = heapq.nsmallest(
            min(NEAREST, group["size"]), placed, key=lambda p: math.dist((x, y), p[:2])
        )
        own = sum(p[2] == group["group"] for p in near)
        rows.append((group["label"], group["size"], own, len(near)))
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("atlas", type=Path, help="an atlas release folder")
    parser.add_argument("--list", action="store_true", help="print every name")
    arguments = parser.parse_args()
    rows = read(arguments.atlas)
    if arguments.list:
        for label, size, own, near in sorted(rows, key=lambda r: (r[2] / r[3], r[0])):
            print(f"{own:3} of {near:2}  {size:5}  {label}")
    # A group smaller than that cannot be most of the 25, wherever its name stands.
    minority = [r[0] for r in rows if r[1] >= MAJORITY > r[2]]
    print(
        f"{len(rows)} names; at least 20 own: {sum(r[2] >= 20 for r in rows)}; "
        f"{MAJORITY} or more: {sum(r[2] >= MAJORITY for r in rows)}; none: {sum(r[2] == 0 for r in rows)}; "
        f"fewest: {min((r[2] for r in rows), default=0)}"
    )
    for label in minority:
        print(f"most of the proteins around this name are not its own: {label}")
    return 1 if minority else 0


if __name__ == "__main__":
    raise SystemExit(main())
