"""Pinned derived artifacts: results the Forge computed once and now only reads.

Some results cannot be reproduced bit for bit on another machine: a UMAP
layout, or the singular vectors behind a projection, depend on the floating
point libraries and processor that computed them. Decision record 12 says what
follows: such a result is computed once by an explicit command, committed
under `forge/derived/`, and pinned in `forge/derived.lock.json` by size and
SHA-256 with its provenance. A build reads the pinned bytes and never computes
them, so the build itself stays byte-identical everywhere.

Provenance names the pinned downloads the result was computed from. A build
refuses a derived artifact whose recorded inputs are not the downloads the lock
pins now: a layout computed from last quarter's embeddings is not this
quarter's layout.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from forge.pipeline.lock import FORGE_ROOT, PROFILES, Lock, LockError, Profile, sha256_file

DERIVED_FORMAT: Final = "forge-derived/1"
DEFAULT_DERIVED: Final = FORGE_ROOT / "derived.lock.json"
DERIVED_DIRECTORY: Final = "derived/"


@dataclass(frozen=True, slots=True)
class DerivedVariant:
    path: str
    bytes: int
    sha256: str


@dataclass(frozen=True, slots=True)
class DerivedArtifact:
    id: str
    description: str
    # The pinned downloads it was computed from, by lock id, with the SHA-256
    # of the full variant each one had at the time.
    inputs: Mapping[str, str]
    # How it was made: command, method, parameters, seed, library versions and
    # anything measured while making it. Copied into every release that uses it.
    provenance: Mapping[str, object]
    variants: Mapping[Profile, DerivedVariant]

    def variant(self, profile: Profile) -> DerivedVariant:
        return self.variants[profile]


@dataclass(frozen=True, slots=True)
class DerivedLock:
    artifacts: Mapping[str, DerivedArtifact]

    def artifact(self, artifact_id: str) -> DerivedArtifact:
        if artifact_id not in self.artifacts:
            raise LockError(f"no derived artifact {artifact_id!r} in derived.lock.json")
        return self.artifacts[artifact_id]


def _variant(raw: object, where: str) -> DerivedVariant:
    if not isinstance(raw, dict) or set(raw) != {"path", "bytes", "sha256"}:
        raise LockError(f"{where}: needs exactly path, bytes and sha256")
    path, size, digest = raw["path"], raw["bytes"], raw["sha256"]
    if (
        not isinstance(path, str)
        or not path.startswith(DERIVED_DIRECTORY)
        or ".." in path
        or path.startswith("/")
    ):
        raise LockError(f"{where}: path must be a relative path under {DERIVED_DIRECTORY}")
    if not isinstance(size, int) or isinstance(size, bool) or size <= 0:
        raise LockError(f"{where}: bytes must be a positive whole number")
    if (
        not isinstance(digest, str)
        or len(digest) != 64
        or any(c not in "0123456789abcdef" for c in digest)
    ):
        raise LockError(f"{where}: sha256 must be 64 lower-case hexadecimal digits")
    return DerivedVariant(path, size, digest)


def parse_derived(text: str) -> DerivedLock:
    try:
        data = json.loads(text)
    except json.JSONDecodeError as error:
        raise LockError(f"derived.lock.json is not valid JSON: {error}") from error
    if not isinstance(data, dict) or data.get("format") != DERIVED_FORMAT:
        raise LockError(f"derived.lock.json must be an object with format {DERIVED_FORMAT!r}")
    raw_artifacts = data.get("artifacts")
    if not isinstance(raw_artifacts, dict):
        raise LockError("derived.lock.json has no artifacts object")
    artifacts: dict[str, DerivedArtifact] = {}
    for artifact_id, raw in raw_artifacts.items():
        where = f"derived artifact {artifact_id}"
        if not isinstance(raw, dict):
            raise LockError(f"{where}: must be an object")
        unknown = sorted(set(raw) - {"description", "inputs", "provenance", *PROFILES})
        if unknown:
            raise LockError(f"{where}: unknown field(s) {', '.join(unknown)}")
        description = raw.get("description")
        inputs = raw.get("inputs")
        provenance = raw.get("provenance")
        if not isinstance(description, str) or not description:
            raise LockError(f"{where}: description must be non-empty text")
        if (
            not isinstance(inputs, dict)
            or not inputs
            or not all(isinstance(v, str) for v in inputs.values())
        ):
            raise LockError(f"{where}: inputs must name at least one pinned download")
        if not isinstance(provenance, dict) or not provenance:
            raise LockError(f"{where}: provenance must be a non-empty object")
        variants: dict[Profile, DerivedVariant] = {}
        for profile in PROFILES:
            if profile not in raw:
                raise LockError(f"{where}: no {profile} variant")
            variants[profile] = _variant(raw[profile], f"{where}, {profile}")
        artifacts[artifact_id] = DerivedArtifact(
            artifact_id, description, dict(inputs), provenance, variants
        )
    return DerivedLock(artifacts)


def read_derived(path: Path = DEFAULT_DERIVED) -> DerivedLock:
    if not path.is_file():
        return DerivedLock({})
    return parse_derived(path.read_text(encoding="utf-8"))


def format_derived(derived: DerivedLock) -> str:
    """Canonical text: sorted keys, two-space indent, final newline."""
    document = {
        "artifacts": {
            a.id: {
                "description": a.description,
                "inputs": dict(sorted(a.inputs.items())),
                "provenance": a.provenance,
                **{
                    p: {
                        "bytes": a.variant(p).bytes,
                        "path": a.variant(p).path,
                        "sha256": a.variant(p).sha256,
                    }
                    for p in PROFILES
                },
            }
            for a in derived.artifacts.values()
        },
        "format": DERIVED_FORMAT,
    }
    return json.dumps(document, indent=2, sort_keys=True, ensure_ascii=False) + "\n"


# Not the command in an artifact's provenance: that is how it was computed then.
RECOMPUTE: Final = {
    "projection": "derive projection",
    "similarity_map": "derive map",
    "alphafold_v6_supplement": "derive supplement",
}


def stale_inputs(artifact: DerivedArtifact, lock: Lock) -> list[str]:
    """Every recorded input that is not the download the lock pins now."""
    problems: list[str] = []
    command = RECOMPUTE.get(artifact.id)
    remedy = "compute it again" if command is None else f"run: python -m forge {command}"
    for input_id, recorded in sorted(artifact.inputs.items()):
        if input_id not in lock.artifacts:
            problems.append(
                f"{artifact.id} was computed from {input_id}, which the lock no longer names"
            )
            continue
        pinned = lock.artifact(input_id).variant("full").sha256
        if pinned != recorded:
            problems.append(
                f"{artifact.id} was computed from {input_id} with SHA-256 {recorded[:16]}…, "
                f"but the lock pins {pinned[:16]}…; {remedy}"
            )
    return problems


def resolve_derived(
    artifact: DerivedArtifact, profile: Profile, forge_root: Path = FORGE_ROOT
) -> Path:
    """The verified local path of a derived artifact's variant for this profile."""
    variant = artifact.variant(profile)
    path = forge_root / variant.path
    label = f"derived {artifact.id} ({profile})"
    if not path.is_file():
        raise LockError(f"{label}: {variant.path} is missing")
    size, digest = sha256_file(path)
    if size != variant.bytes or digest != variant.sha256:
        raise LockError(
            f"{label}: {path.name} is {size} bytes with SHA-256 {digest}, but derived.lock.json "
            f"names {variant.bytes} bytes with SHA-256 {variant.sha256}. A derived artifact "
            "changes only through the command that computes it."
        )
    return path
