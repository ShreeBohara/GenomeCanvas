"""What `forge derive` decides without a network or the analysis libraries."""

from __future__ import annotations

import io
import tarfile

from forge.derive import choose_supplement
from forge.pipeline.runner import without_pinned_results
from forge.stages import STAGES
from forge.structures.archive import held_accessions


def test_the_tables_derive_reads_need_no_pinned_result() -> None:
    free = without_pinned_results(STAGES)
    tables = {t for s in free for t in s.output_names}
    assert {"proteins", "go_annotations", "comments", "cross_references"} <= tables
    assert not any(s.derived for s in free)
    assert "groups" not in {s.name for s in free}


def test_the_archive_is_read_by_name_alone() -> None:
    held = io.BytesIO()
    with tarfile.open(fileobj=held, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name, size in (
            ("AF-P00001-F1-model_v6.cif.gz", 700),
            ("AF-P00001-F1-model_v6.pdb.gz", 512),
            ("AF-P00002-F2-model_v6.cif.gz", 1),
        ):
            info = tarfile.TarInfo(name)
            info.size = size
            tar.addfile(info, io.BytesIO(b"x" * size))
    held.seek(0)
    assert held_accessions(held) == {"P00001", "P00002"}


def test_only_a_model_nobody_holds_is_asked_for() -> None:
    asked: list[str] = []

    def offered(url: str) -> bool:
        asked.append(url)
        return "P00004" in url

    kept = {"P00003": object(), "P00009": object()}
    keep, fetch, missing = choose_supplement(
        ["P00005", "P00004", "P00003", "P00001"],
        {"P00001"},
        kept,  # type: ignore[arg-type]
        offered,
    )
    assert (keep, fetch, missing) == (["P00003"], ["P00004"], ["P00005"])
    assert asked == [
        "https://alphafold.ebi.ac.uk/files/AF-P00004-F1-model_v6.cif",
        "https://alphafold.ebi.ac.uk/files/AF-P00005-F1-model_v6.cif",
    ]
