# Groups format, version 2

The map's groups, their names, the evidence behind each name, and where each
name stands. Written by `_groups_document` in
`forge/src/forge/atlas/release.py`; the rule for the place is
`forge/src/forge/atlas/places.py`. Media type in the manifest:
`"format": "groups/2"`. File extension: `.json`.

Version 1 ([`groups-1.md`](groups-1.md)) gave each group the mean position of
its members, and the map drew the name there. A group is often a crescent or
several islands, and its mean then falls over other groups' proteins: in the
edition before this one, 30 of the 117 names had none of their own proteins
among the 25 nearest. Version 2 replaces that mean with a protein of the group.
Everything else, the groups, their members, their names and the naming rule, is
version 1's. Older files are never rewritten, and a reader keeps reading
`groups/0` and `groups/1`.

## Document

As version 1, except that each group has `place` and no `centre`, and `rule`
has one more sentence, `place`:

```json
{"format": "groups/2",
 "rule": {"place": "…", …},
 "groups": [
  {"group": 7, "size": 323,
   "place": {"accession": "P01130", "at": [12.5, -3.25], "nearest": 25, "own": 25},
   "label": "EGF-like domain", "name": {…}, "terms": […]}, …]}
```

| Field | Meaning |
|---|---|
| `place.accession` | The member the name stands on. |
| `place.at` | That protein's position, the same value as in the points file. |
| `place.nearest` | How many placed proteins nearest to it were counted, itself included: 25, or every placed protein if there are fewer. |
| `place.own` | How many of those belong to the group. |

There is no `centre`. The members' mean is not a place on the map that means
anything, and leaving it out keeps it from being used as one.

## The rule for the place

1. For each member, take the 25 placed proteins nearest to it, itself included,
   and count those of its own group. The member with the most wins.
2. **Ties.** Many members of a large group have all 25. Among them, count again
   among as many nearest proteins as the group has members, and the most wins.
   This prefers the group's largest island to a small one.
3. Among those still equal, the member closest to the group's proteins found in
   step 2, by the sum of the squared distances, wins. This is the middle of the
   island and not its edge.
4. Then the first accession.

**The same answer on every machine.** Positions are rounded to a grid of 1/1024
of a map unit and distances compared as squared whole numbers, which are exact.
Two proteins at the same distance are taken in the order of their accessions.
Nothing depends on how a processor or a library adds up fractions, so macOS and
Linux choose the same protein.

**One name, one place.** A group in several islands is named once, on the
island the rule prefers; its other islands carry no name. Naming each island
would show one name twice, and a reader could take them for two groups. The
colour of the points and the protein's own page still say which group a protein
on another island is in.

**The sample.** The sample holds few members of each group, so its places are
chosen again among the sample's own proteins and are not the full map's.

## What the build checks

The check "groups: names stand among their own proteins" stops the build when a
named group's place is not one of its members, is not where that member is, or
says a different `own` than a count made separately; and when a named group of
at least 13 members has fewer than 13 of its own among the 25, which is to say
when other groups' proteins outnumber its own around its name. A smaller group
cannot reach 13 however it lies, so it only has to stand on a member.

## Rules a reader enforces

Version 1's, and:

- `place` is present, `at` is two finite numbers, `nearest` and `own` are at
  least 1, and `own` is not more than `nearest`.
- `place.accession` is a protein of the release and a member of the group.
- `place.at`, in single precision, is that protein's position in the points
  file.

A reader of `groups/0` or `groups/1` has only `centre`. It draws the name there,
as those editions did.
