"""`python -m forge sample`: choose the sample proteins, and cut their snapshots."""

from __future__ import annotations

import gzip
import json
import re
import sys
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Final

import h5py
import numpy as np

from forge.atlas.embeddings import EMBEDDINGS_ARTIFACT, PROTEOME_ARTIFACT, read_embeddings
from forge.atlas.keyword_list import ARTIFACT as KEYWORD_ARTIFACT
from forge.derive import cut_sample_map
from forge.pipeline.arrow import decode_parquet
from forge.pipeline.derived import (
    DEFAULT_DERIVED,
    DerivedLock,
    DerivedVariant,
    format_derived,
    read_derived,
    resolve_derived,
    stale_inputs,
)
from forge.pipeline.lock import (
    DEFAULT_LOCK,
    FORGE_ROOT,
    Lock,
    Variant,
    format_lock,
    read_lock,
    sha256_file,
)
from forge.sample import (
    cut_fasta,
    cut_hgnc,
    cut_tsv,
    cut_uniprot_xml,
    format_accession_list,
    gzip_bytes,
    parse_accession_list,
    read_lines,
    select_sample,
    v1_accessions,
    write_if_changed,
)
from forge.stages import STAGES
from forge.structures.inputs import read_archive, read_snapshot, write_snapshot

SNAPSHOTS: Final = FORGE_ROOT / "snapshots"
ACCESSION_LIST: Final = SNAPSHOTS / "sample-accessions.tsv"
STRUCTURE_ARCHIVE: Final = "alphafold_human_structures"
STRUCTURE_SUPPLEMENT: Final = "alphafold_v6_supplement"
SNAPSHOT_FILES: Final = {
    STRUCTURE_ARCHIVE: "snapshots/alphafold_v6.sample.bin.xz",
    "uniprot_human_xml": "snapshots/uniprot_sprot_human.sample.xml.gz",
    "uniprot_human_annotation_scores": "snapshots/uniprot_annotation_scores.sample.tsv.gz",
    "hgnc_complete_set": "snapshots/hgnc_complete_set.sample.tsv.gz",
    EMBEDDINGS_ARTIFACT: "snapshots/uniprot_embeddings.sample.h5",
    PROTEOME_ARTIFACT: "snapshots/uniprot_proteome_UP000005640.sample.fasta.gz",
    KEYWORD_ARTIFACT: "snapshots/uniprot_keywlist.sample.txt.gz",
}
# Snapshots whose record count is the sample list's. The others are cut by other rules.
_COUNTED: Final = ("uniprot_human_xml", "uniprot_human_annotation_scores")


def _embeddings_snapshot(full: Path, accessions: list[str], out: Path) -> int:
    """Write the chosen vectors unchanged, one dataset per accession, as UniProt does."""
    vectors = read_embeddings(full, accessions)
    out.parent.mkdir(parents=True, exist_ok=True)
    with h5py.File(out, "w", track_order=False) as handle:
        for accession in sorted(vectors):
            handle.create_dataset(
                accession, data=np.frombuffer(vectors[accession], dtype="<f2"), track_times=False
            )
    return len(vectors)


_HGNC_REF: Final = re.compile(rb'<dbReference type="HGNC" id="(HGNC:[0-9]+)"')
_NEEDED: Final = ("proteins", "sequences", "isoforms", "features", "cross_references", "crosswalk")


def select(release: Path) -> int:
    manifest = json.loads((release / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("profile") != "full":
        print("choose the sample from a full release", file=sys.stderr)
        return 1
    schemas = {s.name: s for stage in STAGES for s in stage.outputs}
    tables = {
        name: decode_parquet(
            (release / manifest["tables"][name]["path"]).read_bytes(), schemas[name]
        )
        for name in _NEEDED
    }
    chosen = select_sample(tables, v1_accessions())
    changed = write_if_changed(ACCESSION_LIST, format_accession_list(chosen).encode("utf-8"))
    print(
        f"{len(chosen)} accessions {'written to' if changed else 'unchanged in'} "
        f"{ACCESSION_LIST.name}"
    )
    return 0


def _cut_structure_sources(archive_path: Path, wanted: set[str], lock: Lock) -> None:
    derived = read_derived()
    artifact = derived.artifact(STRUCTURE_SUPPLEMENT)
    if problems := stale_inputs(artifact, lock):
        raise ValueError("; ".join(problems))
    full = resolve_derived(artifact, "full", FORGE_ROOT)
    archive_output = FORGE_ROOT / SNAPSHOT_FILES[STRUCTURE_ARCHIVE]
    relative = artifact.variant("sample").path
    with TemporaryDirectory(dir=archive_output.parent) as temporary:
        archive_copy = Path(temporary) / "archive.xz"
        supplement_copy = Path(temporary) / "supplement.xz"
        count = write_snapshot(
            archive_copy, read_archive(archive_path, wanted), selected_accessions=wanted
        )
        extra = write_snapshot(
            supplement_copy,
            (m for m in read_snapshot(full) if m.accession in wanted),
            selected_accessions=wanted,
        )
        size, digest = sha256_file(supplement_copy)
        archive_copy.replace(archive_output)
        supplement_copy.replace(FORGE_ROOT / relative)
    updated = replace(
        artifact, variants={**artifact.variants, "sample": DerivedVariant(relative, size, digest)}
    )
    updated_lock = DerivedLock({**derived.artifacts, artifact.id: updated})
    write_if_changed(DEFAULT_DERIVED, format_derived(updated_lock).encode("utf-8"))
    print(f"{count} archive models and {extra} supplemental models for {len(wanted)} accessions")


def cut(cache: Path) -> int:
    lock = read_lock()
    accessions = parse_accession_list(ACCESSION_LIST.read_text(encoding="utf-8"))
    wanted = set(accessions)

    def full_path(artifact_id: str) -> Path:
        path = cache / "downloads" / lock.artifact(artifact_id).variant("full").sha256
        if not path.is_file():
            raise SystemExit(f"{artifact_id} is not in the download cache; run a full build first")
        return path

    xml, found = cut_uniprot_xml(read_lines(full_path("uniprot_human_xml")), wanted)
    missing = sorted(wanted - set(found))
    if missing:
        print(
            f"{len(missing)} sampled accession(s) are not in the pinned XML: {missing[:5]}; "
            "choose the sample again with: python -m forge sample select --release <full tables>",
            file=sys.stderr,
        )
        return 1
    scores = gzip.decompress(full_path("uniprot_human_annotation_scores").read_bytes()).decode(
        "utf-8"
    )
    hgnc_ids = {m.decode("ascii") for m in _HGNC_REF.findall(xml)}
    hgnc = cut_hgnc(full_path("hgnc_complete_set").read_text(encoding="utf-8"), wanted, hgnc_ids)
    proteome = gzip.decompress(full_path(PROTEOME_ARTIFACT).read_bytes()).decode("utf-8")
    contents = {
        PROTEOME_ARTIFACT: gzip_bytes(cut_fasta(proteome, wanted).encode("utf-8")),
        KEYWORD_ARTIFACT: gzip_bytes(full_path(KEYWORD_ARTIFACT).read_bytes()),
        "uniprot_human_xml": gzip_bytes(xml),
        "uniprot_human_annotation_scores": gzip_bytes(cut_tsv(scores, wanted).encode("utf-8")),
        "hgnc_complete_set": gzip_bytes(hgnc.encode("utf-8")),
    }
    _cut_structure_sources(full_path(STRUCTURE_ARCHIVE), wanted, lock)
    artifacts = dict(lock.artifacts)
    embedded = _embeddings_snapshot(
        full_path(EMBEDDINGS_ARTIFACT), accessions, FORGE_ROOT / SNAPSHOT_FILES[EMBEDDINGS_ARTIFACT]
    )
    print(f"{embedded} of {len(accessions)} sampled proteins have an embedding")
    for artifact_id in [*contents, EMBEDDINGS_ARTIFACT, STRUCTURE_ARCHIVE]:
        relative = SNAPSHOT_FILES[artifact_id]
        if artifact_id in contents:
            write_if_changed(FORGE_ROOT / relative, contents[artifact_id])
        size, digest = sha256_file(FORGE_ROOT / relative)
        counted = artifact_id in _COUNTED
        sample = Variant(
            bytes=size,
            sha256=digest,
            url=None,
            path=relative,
            reported_records=len(accessions) if counted else None,
            reported_by="the sample accession list, snapshots/sample-accessions.tsv"
            if counted
            else None,
        )
        artifacts[artifact_id] = replace(
            artifacts[artifact_id], variants={**artifacts[artifact_id].variants, "sample": sample}
        )
        print(f"{relative}: {size} bytes, SHA-256 {digest}")
    DEFAULT_LOCK.write_text(format_lock(Lock(artifacts)), encoding="utf-8")
    print(f"wrote {DEFAULT_LOCK.name}")
    cut_sample_map(wanted)
    return 0
