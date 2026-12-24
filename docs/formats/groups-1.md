# Groups format, version 1

The map's groups with readable names and the evidence behind each name.
Written by `_groups_document` in `forge/src/forge/atlas/release.py`; the
naming rule is `forge/src/forge/atlas/names.py`. Media type in the manifest:
`"format": "groups/1"`. File extension: `.json`.

Version 0 (described in [`atlas-release-v1.md`](atlas-release-v1.md#groups0))
named each group by its most significant passing term, whatever it was, so five
groups were called "Signal" and names mixed vocabularies' capitals. Version 1
keeps the groups, their members, sizes and centres exactly as they were and
changes only the names. Version 0 files are never rewritten, and a reader keeps
reading them (decision record 15).

## Document

```json
{"format": "groups/1",
 "rule": {"q_max": 0.01, "fold_min": 2.0, "count_min": 3, "coverage_min": 0.2,
          "test": "…", "naming": "…",
          "broad_terms": [{"term_id": "KW-0597", "term": "Phosphoprotein", "reason": "…"}, …],
          "rewordings": [{"term_id": "GO:0000981",
                          "term": "DNA-binding transcription factor activity, RNA polymerase II-specific",
                          "wording": "DNA-binding transcription factor activity", "reason": "…"}, …]},
 "groups": [
  {"group": 7, "size": 323, "centre": [12.5, -3.25],
   "label": "EGF-like domain",
   "name": {"text": "EGF-like domain", "wording": "verbatim",
            "term": "EGF-like domain", "term_id": "KW-0245", "source": "keyword",
            "rank": 3, "count": 129, "fold": 33.1, "p_value": 1e-175, "q_value": 1e-170},
   "terms": [{"rank": 1, "term": "Signal", "term_id": "KW-0732", "source": "keyword",
              "count": 310, "fold": 5.4, "p_value": 0.0, "q_value": 0.0,
              "broad": true, "names_group": null}, …]}, …]}
```

Keys are sorted and there is no white space, so identical inputs give
identical bytes.

## Fields

`group`, `size` and `centre` are as in version 0: groups are numbered from 0
by size in the full map, sizes in the sample count only the sample's members,
and `centre` is the members' mean position.

`label` is the name to show, or null when the group has no name. It always
equals `name.text`, so a reader that only wants the words can keep reading
`label`.

`name` is null exactly when `label` is. Otherwise:

| Field | Meaning |
|---|---|
| `text` | The words to show. |
| `wording` | `verbatim`: the vocabulary's words exactly. `capitalised`: the same words with a capital first letter, because the first word is all lower case. `reworded`: GenomeCanvas's wording from `rule.rewordings`, which says why. |
| `term`, `term_id`, `source` | The annotation the name stands for, in its vocabulary's words: a UniProt keyword (`KW-…`), a GO term asserted by a curator (`GO:…`) or a UniProt family (`family:` and the family's name). A screen shows `term` beside any name that is not verbatim. |
| `rank` | The term's place among the group's terms that could name it, 1 being the most significant. It is not always 1: see the rule below. |
| `count`, `fold`, `p_value`, `q_value` | The test's numbers for the term in this group, as in version 0. `count` of `size` is the share of members that carry it. |

`terms` lists the group's five most significant terms that could name it,
whether or not they do, with the test's numbers and two more fields:

- `broad`: true for a term in `rule.broad_terms`, which never names a group.
- `names_group`: the group whose name this term would read as, if any group's
  does: this group's own number for its name's term, another group's number for
  a name that group holds, null otherwise.

`rule.broad_terms` and `rule.rewordings` are the whole tables the release was
named with, each row with its reason, so a reader can check every name against
them without the Forge.

## The naming rule

1. A term can name a group only if it passes the test in version 0: q at most
   `q_max`, at least `fold_min` times as common as on the whole map, at least
   `count_min` members, and carried by at least `coverage_min` of the members.
2. A broad term never names a group: a sequence feature or modification found
   on unrelated proteins (Signal, Transmembrane helix, Coiled coil,
   Phosphoprotein, Glycoprotein), a compartment or binding as wide as the
   cytoplasm or the nucleus, or a GO term known to say little about function.
3. No two groups show the same name, compared ignoring case, hyphens and
   spacing. Each group asks for its terms in order of significance; when two
   want the same name, the group where the larger share of members carry it
   keeps it (equal shares: the smaller p-value, then the lower group number), and
   the other asks for its next term. This is Gale and Shapley's
   deferred-acceptance procedure, so the result does not depend on the order
   groups ask in, and no group would rather hold a name that describes it better
   than it describes the group holding it.
4. A group left with no term has no name.
5. A name keeps its vocabulary's words. Only its first letter is capitalised,
   when the first word is all lower case; a rewording only removes words (a
   Transporter Classification number, an abbreviation in brackets, a qualifier
   after a comma) and is listed with its reason.

## Rules a reader enforces

On top of version 0's checks (a group number once, sizes at least 1, finite
centres, probabilities from 0 to 1):

- `label` equals `name.text`, and both are null or neither is.
- `wording` is one of the three values, and `text` follows from `term` by it:
  equal for `verbatim`; equal but for a capital first letter, and different,
  for `capitalised`; the `wording` of the row in `rule.rewordings` with the
  same `term_id` and `term` for `reworded`.
- `name.term_id` is not in `rule.broad_terms`.
- `name.count` is at least `rule.coverage_min` times `size`.
- No two groups' labels are the same name, compared ignoring case, hyphens and
  spacing.
- The manifest's `files.groups.format` and the document's `format` agree.

A reader of `groups/0` treats its `label` as a verbatim name whose evidence is
the term with `label_term_id`, and has no `broad` or `names_group` to show.
