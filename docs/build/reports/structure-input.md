STATUS: DONE
Exit criteria: 4 of 4 passed.

## 1. Source and inventory

The official human v6 archive and the local file both measured 5,177,506,304 bytes. Local SHA-256 was `1de6f3d7df0373be7d49e61cb4a9eb501b0a2216aeec262471812fac9faeeaa6`. A full tar inventory found 23,586 mmCIF members and 23,586 matching PDB members, representing 20,550 accessions. Exactly 215 accessions had multiple fragments. The reader checks physical headers, flat file names, version, size, padding, pairing, duplicates and the tar ending. Bounded gzip inflation checks member integrity. No archive path is extracted.

AlphaFold DB v6 used UniProt 2025_03. Model files carry the accession, residue window, sequence version date and checksum for the source sequence. The download page and the model files state CC BY 4.0. The ledger credits DeepMind, Fleming et al. (2025) and Jumper et al. (2021). [Release notes](https://ftp.ebi.ac.uk/pub/databases/alphafold/CHANGELOG.txt) · [Download and attribution](https://alphafold.ebi.ac.uk/download)

Of 20,429 reviewed entries in the edition, 20,288 had an archive model. Of the remaining 141, UniProt linked 98 to AlphaFold DB. GET requests for those specific v6 model files returned 95 models totalling 24,819,192 bytes. All were complete, single-piece predictions of 20–1,061 residues, with verified sequence checksums. O94854, P49895 and Q9NS40 returned HTTP 404. Those three and 43 entries without an archive model or UniProt link still lack a model here. The individual file URLs, sizes and hashes are in the derived lock.

## 2. Offline sources and independent comparisons

From `forge/`, run `python -m forge.structures.snapshot <archive> --output <sample-copy.xz>`. A second cut from the authenticated tar printed `643 models, 6304752 bytes`. The output matched the committed sample using `cmp` (exit 0), SHA-256 `8f35adf9cb368fdc0a41c1c308ba63eab002e37071847e9527a090e7532eed8f`. It contains every archive piece for 187 of the sample's 200 accessions, including the complete series for 12 fragmented proteins.

From `forge/`, `python -m forge.structures.supplement --cache ../build/forge-cache/downloads` retrieves each pinned original and recreates both supplemental snapshots. With `--local <original-cif-directory> --output <comparison-directory>`, the independent regeneration verified all 95 file hashes and reproduced both committed outputs. Full was 226,100 bytes (`57cc1fdf1d65381ad6c2c4e032644ebc6c8f4ae59eab341cd9edf031541d7d33`), sample was 1,800 bytes (`d397e6c871e961f5bc653c706eeb50d19b00c623912cc4a497976d92af22943f`). I3L3L1 adds one sample protein, giving 188 with structures and 12 without.

The two unmodified, attributed model pairs in the fixtures are human insulin and histone H4. Reading PDB DBREF, SEQRES and fixed-column ATOM independently agreed on both sequences, accession and residue range. All 639 coordinate components and 213 per-residue confidence scores matched exactly. The C-alpha coordinate and pLDDT maximum differences were zero.

## 3. Source fields and discrepancies

Both readers in `forge.structures.inputs` yield `SourceModel`: source accession and fragment, inclusive source window, sequence, full source CRC64 and sequence date, C-alpha coordinates in integer thousandths of an ångström, local and global pLDDT in integer hundredths, and per-residue secondary structure. The snapshot stores these parsed fields losslessly in a little-endian stream compressed with XZ. The reader verifies complete source sequences after reconciling fragment overlaps.

The C-alpha must agree with the local confidence row on residue and pLDDT, and with the SIFTS mapping on accession, residue and position. Each model's printed global pLDDT and its local scores can each have been rounded to two decimal places. Their difference may therefore reach one hundredth. For histone H4, the file gives 89.83 and its local scores average 89.8326. The earlier single-entry API check recorded 89.81. This input uses the file. [Earlier source comparison](phase-2b-paused.md)

Secondary structure comes from the model's DSSP ranges. Alpha, 3–10 and pi helices are H. STRN is E. Polyproline II, turns, bends and unassigned residues are C. Unknown assignments or overlapping ranges stop the reader. Every sample fragment began at 1 + 200 × (fragment number − 1). The last fragment can be shorter than 1,400 residues. For example, titin F166 covers 33,001–34,350.

## 4. Full traversal and checks

A single-process indexed traversal timed with a monotonic clock parsed all 23,586 original mmCIF models in 214.30 seconds. Reconstructing the source sequences from their overlaps found zero conflicts and zero checksum mismatches. To repeat the all-model validation with the streaming production interface, exhaust `read_archive(Path("<archive>"))`, e.g. `print(sum(1 for _ in read_archive(archive_path)))`. The lead cancelled a subsequent optional full-cache generation while the release worker was reading the archive. There is no completed full cache from this worker.

From `forge/`, `ruff check src/forge/structures` passed and `python -m mypy src/forge/structures` reported no issues. `python -m pytest -q src/forge/test_ledger.py src/forge/structures` passed 45 tests. Removing the matching of the internal entry ID to its file name made the corresponding fixture test fail with `DID NOT RAISE`. Restoring it passed all six source-contradiction cases. Raw archive corruption, duplicate or unpaired members, missing and inconsistent source fields, snapshot damage and atomic write failure are covered.

Implementation revision `22aaa3f` on local v2.

## Integration review: changing the sample selection

The ordinary `python -m forge sample cut` now selects all matching archive fragments and recuts the verified full supplement for the same accessions. It updates both locks. Both sample snapshots carry the digest of the entire selected set. `python -m forge lock verify` checks that digest against the sample accession file, and `read_snapshot(..., expected_accessions=...)` checks against the release's protein list. Two selections that have the same available models but different missing accessions are distinguishable.

The version-2 sample files supersede the original sample hashes in section 2. The archive subset is 6,288,144 bytes, SHA-256 `07110fa6998dbaae08eae8f6b88e523f6ad467fb7e4d418a4776497e7edf5ad6`. The supplemental subset is 1,832 bytes, SHA-256 `2069a18b043d964ca65861086b8625e49f5a9852f6ff828f242b9f938702c1b3`. Decompressing both versions and comparing the record payloads found 12,225,338 and 2,932 identical bytes respectively. Rebuilding both supplement profiles from the 95 individually pinned original files reproduced their expected hashes.

The normal cut entry point ran twice with a small tar made of the original insulin and histone H4 fixtures. The regression checks archive and supplement inclusion, exclusion, empty-archive coverage, both new pins, and rejection when one absent accession is exchanged for another. Disabling the digest comparison made that test fail with `DID NOT RAISE ValueError`. Restoring it passed. The structure and sample selection suites passed all 22 tests. Ruff and strict mypy passed for the affected modules. This integration check used the small tar and the existing independently verified sample records.
