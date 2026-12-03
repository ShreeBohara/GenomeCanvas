"""Compare a clean Forge build against every file in the macOS reference build."""

import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def inventory(build: Path, profile: str) -> dict[str, str]:
    hashes: dict[str, str] = {}
    for folder in (build / "tables" / profile, build / "release" / f"atlas-{profile}"):
        if not (folder / "manifest.json").is_file():
            raise ValueError(f"Missing release manifest in {folder}")
        for file in sorted(folder.rglob("*")):
            if file.is_file():
                with file.open("rb") as source:
                    hashes[file.relative_to(build).as_posix()] = hashlib.file_digest(
                        source, "sha256"
                    ).hexdigest()
    return hashes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", choices=("sample", "full"))
    parser.add_argument("--build", type=Path, default=ROOT / "build")
    parser.add_argument("--record", action="store_true", help="write a reviewed reference build")
    args = parser.parse_args()
    current = inventory(args.build, args.profile)
    expected_path = ROOT / "forge" / "checksums" / f"{args.profile}.json"
    if args.record:
        expected_path.parent.mkdir(exist_ok=True)
        expected_path.write_text(json.dumps(current, indent=2, sort_keys=True) + "\n", "utf-8")
        print(f"Recorded {len(current)} files for {args.profile}")
        return 0
    expected = json.loads(expected_path.read_text("utf-8"))
    changed = sorted(name for name in current.keys() | expected.keys()
                     if current.get(name) != expected.get(name))
    if changed:
        for name in changed:
            print(f"{name}: expected {expected.get(name)}, got {current.get(name)}")
        return 1
    print(f"{args.profile}: all {len(current)} files match the macOS SHA-256 inventory")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
