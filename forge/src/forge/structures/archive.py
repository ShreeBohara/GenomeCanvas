"""Read the pinned flat tar as data. No file names are ever extracted."""

from __future__ import annotations

import re
import tarfile
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from os import SEEK_CUR
from typing import BinaryIO

MEMBER = re.compile(r"AF-([A-Z0-9]{6,10})-F([1-9][0-9]{0,3})-model_v(6)\.(cif|pdb)\.gz")
MAX_COMPRESSED = 8 << 20
MAX_TEXT = 16 << 20
BLOCK = 512


@dataclass(frozen=True, slots=True)
class MemberName:
    accession: str
    fragment: int
    version: int
    format: str

    @property
    def entry_id(self) -> str:
        return f"AF-{self.accession}-F{self.fragment}"


def parse_member_name(name: str) -> MemberName:
    match = MEMBER.fullmatch(name)
    if match is None:
        raise ValueError(f"unexpected archive name {name!r}")
    return MemberName(match[1], int(match[2]), int(match[3]), match[4])


def held_accessions(stream: BinaryIO) -> set[str]:
    """Every protein the archive has a model of, from the names alone, skipping the models.

    For a file whose hash the lock has already vouched for; `members` checks the tar itself.
    """
    held: set[str] = set()
    while (header := stream.read(BLOCK)) != bytes(BLOCK):
        info = tarfile.TarInfo.frombuf(header, "ascii", "strict")
        held.add(parse_member_name(info.name).accession)
        stream.seek(info.size + (-info.size) % BLOCK, SEEK_CUR)
    return held


def gunzip(data: bytes) -> bytes:
    inflater = zlib.decompressobj(16 + zlib.MAX_WBITS)
    out = inflater.decompress(data, MAX_TEXT + 1)
    if len(out) > MAX_TEXT or not inflater.eof or inflater.unused_data:
        raise ValueError("overlarge, truncated or concatenated gzip member")
    return out


def members(stream: BinaryIO) -> Iterator[tuple[MemberName, bytes]]:
    seen: dict[tuple[str, int], set[str]] = {}
    while True:
        header = stream.read(BLOCK)
        if header == bytes(BLOCK):
            if stream.read(BLOCK) != bytes(BLOCK) or any(
                chunk.strip(b"\x00") for chunk in iter(lambda: stream.read(1 << 20), b"")
            ):
                raise ValueError("invalid tar ending")
            break
        info = tarfile.TarInfo.frombuf(header, "ascii", "strict")
        if info.type not in (tarfile.AREGTYPE, tarfile.REGTYPE) or info.linkname:
            raise ValueError(f"unexpected tar member type {info.type!r}")
        name = parse_member_name(info.name)
        key = (name.accession, name.fragment)
        formats = seen.setdefault(key, set())
        if name.format in formats:
            raise ValueError(f"duplicate tar member {info.name}")
        formats.add(name.format)
        if not 0 < info.size <= MAX_COMPRESSED:
            raise ValueError(f"invalid member size {info.size}")
        compressed = stream.read(info.size)
        padding = (-info.size) % BLOCK
        if len(compressed) != info.size or stream.read(padding) != bytes(padding):
            raise ValueError(f"truncated or invalid tar member {info.name}")
        yield name, compressed
    if not seen or any(formats != {"cif", "pdb"} for formats in seen.values()):
        raise ValueError("missing mmCIF or PDB member")
