"""The Forge's command line.

    python -m forge build --profile sample|full --out <folder> [--atlas-out <folder>]
    python -m forge lock verify
    python -m forge lock refresh uniprot|hgnc
    python -m forge sample select
    python -m forge sample cut
    python -m forge dictionary [--check]
    python -m forge derive projection|map|supplement

`build` is the pipeline. The sample profile reads only files committed to the
repository and cannot open a network connection. The full profile downloads
what the lock names, once, into `build/forge-cache/downloads/`.
"""

from __future__ import annotations

import argparse
import sys
import time
from collections.abc import Sequence
from datetime import date
from pathlib import Path
from typing import Final

from forge import cli_build, cli_lock, cli_sample, dictionary
from forge.pipeline.fetch import StorageError
from forge.pipeline.lock import FORGE_ROOT, LockError
from forge.pipeline.runner import BuildError

REPOSITORY: Final = FORGE_ROOT.parent
DEFAULT_CACHE: Final = REPOSITORY / "build" / "forge-cache"


DERIVED_RESULTS: Final = ("projection", "map", "supplement")


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m forge", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)

    build = commands.add_parser("build", help="run the pipeline and write a table release")
    build.add_argument("--profile", choices=("sample", "full"), required=True)
    build.add_argument("--out", type=Path, required=True, help="folder to write the release into")
    build.add_argument("--cache", type=Path, default=DEFAULT_CACHE, help="download and stage cache")
    build.add_argument(
        "--atlas-out", type=Path, default=None, help="also write the atlas release into this folder"
    )
    build.add_argument(
        "--today", type=date.fromisoformat, default=None, help="date for the ledger check"
    )

    lock = commands.add_parser("lock", help="check or refresh the pinned downloads")
    lock_commands = lock.add_subparsers(dest="lock_command", required=True)
    lock_commands.add_parser("verify", help="check the committed sample snapshots against the lock")
    refresh = lock_commands.add_parser(
        "refresh", help="pin the current upstream files (uses the network)"
    )
    refresh.add_argument("source", choices=cli_lock.REFRESHERS)
    refresh.add_argument("--cache", type=Path, default=DEFAULT_CACHE)

    sample = commands.add_parser("sample", help="choose the sample proteins and cut the snapshots")
    sample_commands = sample.add_subparsers(dest="sample_command", required=True)
    select = sample_commands.add_parser(
        "select", help="rewrite the sample accession list from a full build"
    )
    select.add_argument("--release", type=Path, required=True, help="a full table release folder")
    cut = sample_commands.add_parser("cut", help="cut the snapshots from the cached full downloads")
    cut.add_argument("--cache", type=Path, default=DEFAULT_CACHE)

    derive = commands.add_parser(
        "derive", help="compute and pin a derived artifact (needs: uv sync --group analysis)"
    )
    derive.add_argument("what", choices=DERIVED_RESULTS)
    derive.add_argument("--cache", type=Path, default=DEFAULT_CACHE)
    derive.add_argument(
        "--today", type=date.fromisoformat, default=None, help="date for the ledger check"
    )

    docs = commands.add_parser("dictionary", help="write the data dictionary from the schemas")
    docs.add_argument(
        "--check", action="store_true", help="fail if the committed dictionary is stale"
    )

    args = parser.parse_args(argv)
    started = time.monotonic()
    if args.command == "build":
        today: date = args.today if args.today is not None else date.today()
        code = cli_build.build(args.profile, args.out, args.cache, today, args.atlas_out)
        print(f"wall time {time.monotonic() - started:.1f} s")
        return code
    if args.command == "lock":
        if args.lock_command == "verify":
            return cli_lock.verify()
        return cli_lock.refresh(args.source, args.cache)
    if args.command == "sample":
        if args.sample_command == "select":
            return cli_sample.select(args.release)
        return cli_sample.cut(args.cache)
    if args.command == "derive":
        from forge import derive as derive_module

        commands_by_name = {
            "projection": derive_module.projection,
            "map": derive_module.similarity_map,
            "supplement": derive_module.supplement,
        }
        try:
            code = commands_by_name[args.what](args.cache, args.today or date.today())
        except (BuildError, LockError, StorageError, OSError) as error:
            print(f"nothing was pinned: {error}", file=sys.stderr)
            code = 1
        print(f"wall time {time.monotonic() - started:.1f} s")
        return code
    return dictionary.main(check=args.check)


if __name__ == "__main__":
    sys.exit(main())
