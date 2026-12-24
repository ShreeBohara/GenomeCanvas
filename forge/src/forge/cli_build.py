"""`python -m forge build`: run every stage and write the table release."""

from __future__ import annotations

import resource
import sys
from datetime import date
from pathlib import Path

from forge.atlas.release import (
    FIRST_PAINT_TARGET_BYTES,
    build_atlas_files,
    write_atlas,
)
from forge.atlas.release import release_name as atlas_release_name
from forge.ledger import DEFAULT_LEDGER, parse_ledger, read_ledger
from forge.pipeline.fetch import fetch_pinned
from forge.pipeline.lock import LockError, Profile, read_lock
from forge.pipeline.manifest import (
    build_release_files,
    clear_failure,
    release_name,
    write_failure,
    write_release,
)
from forge.pipeline.offline import forbid_network
from forge.pipeline.runner import BuildError, run_build
from forge.stages import STAGES


def _peak_memory_mb() -> float:
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    # Linux reports kilobytes, macOS bytes.
    return peak / (1 << 20) if sys.platform == "darwin" else peak / 1024


def build(
    profile: Profile, out: Path, cache: Path, today: date, atlas_out: Path | None = None
) -> int:
    if profile == "sample":
        forbid_network()
    try:
        result = run_build(
            STAGES,
            lock=read_lock(),
            ledger=parse_ledger(read_ledger(DEFAULT_LEDGER)),
            profile=profile,
            today=today,
            cache_root=cache,
            fetch=None if profile == "sample" else fetch_pinned,
            log=print,
        )
    except (BuildError, LockError) as error:
        problems = error.problems if isinstance(error, BuildError) else (str(error),)
        print("build stopped:", file=sys.stderr)
        for problem in problems:
            print(f"  - {problem}", file=sys.stderr)
        print(f"{out} was left as it was", file=sys.stderr)
        return 1

    for stage in result.stages:
        print(f"stage {stage.name}: {'cached' if stage.cached else 'ran'} in {stage.seconds} s")
    passed = sum(c.passed for c in result.checks)
    print(f"checks: {passed} passed, {len(result.checks) - passed} failed")
    for check in result.checks:
        if not check.passed:
            print(
                f"  FAILED ({check.severity}) {check.name}: {check.detail} {list(check.examples)}"
            )
    if result.failed_errors or len(result.stages) < len(STAGES):
        report = write_failure(result, out)
        print(f"build failed; check report written to {report}", file=sys.stderr)
        print(f"{out} was left as it was", file=sys.stderr)
        return 1

    # Both are made before either is written, so a fault in one cannot leave the two apart.
    files = build_release_files(result)
    atlas = build_atlas_files(result) if atlas_out is not None else {}
    write_release(files, out)
    clear_failure(out)
    print(f"release {release_name(profile)} written to {out}")
    for name in sorted(result.tables):
        table = result.tables[name]
        print(f"  table {name}: {table.num_rows} rows")
    for name, data in sorted(files.items()):
        print(f"  {len(data):>10} bytes  {name}")
    if atlas_out is not None:
        write_atlas(atlas, atlas_out)
        print(f"release {atlas_release_name(profile)} written to {atlas_out}")
        for name, data in sorted(atlas.items()):
            print(f"  {len(data):>10} bytes  {name}")
        points = next(len(d) for n, d in atlas.items() if n.startswith("points."))
        print(
            f"first paint: points file {points} bytes, target {FIRST_PAINT_TARGET_BYTES} "
            f"({points / FIRST_PAINT_TARGET_BYTES:.0%})"
        )
    print(f"peak memory {_peak_memory_mb():.0f} MB")
    return 0
