STATUS: DONE
9 of 9 exit criteria passed. Branch `claude/names-search-updates-285e78`; the last commit before this report is `adf00ad`. Nothing was pushed.

Names on the map stand on their own proteins. A protein is found by its everyday names, by the names of the parts it is cut into, and by words the record has apart. A new UniProt release can be built from the lock, rehearsed end to end. No position, group, label or label's evidence changed.

## Exit criteria

### 1. Every check

All on `adf00ad`, with a clean tree before and after. `check` and `check:py` ran side by side, then the other two.

| Part | Exit | Time | Load | Last lines |
|---|---|---|---|---|
| `corepack pnpm check` | 0 | 35 s | 99 | 200 query, 162 app, 113 protocol, 104 engine and 37 interface tests passed; "First-load JavaScript: 123.2 KB gzip, within the 150.0 KB budget." |
| `corepack pnpm check:py` | 0 | 125 s | 59 | "334 passed", then the sample build with "71 passed, 0 failed" |
| `corepack pnpm check:e2e` | 0 | 269 s | 63 | "163 passed (3.8m)" |
| `corepack pnpm e2e:full` | 0 | 186 s | 32 | "48 passed (1.3m)" |

**`check:e2e` failed four times before this:**

| Commit | Load | What failed | Why |
|---|---|---|---|
| `cacb84b` | 39 | `commands.spec.ts:151`, the last result scrolls into view | My fault, and a real one. The count's line was 28.8 pixels high, and the list stopped a pixel short. Fixed in `57575c0`; failed 3 of 3 before and passed 5 of 5 after. |
| `d225229` | 57 | `map-engine.spec.ts:186`, two camera positions instead of three; `map-shapes.spec.ts:92`, below | Too few frames. Alone, the two files passed, 22 and 6 tests. |
| `d225229` | 65 | `map-shapes.spec.ts:92` | See below. |
| `d225229` | 53 | `search.spec.ts:82`, the count | My new test read the two totals at different moments. Fixed in `adf00ad`; the file then passed 66 of 66. |

**`map-shapes.spec.ts:92`, "a zoom out during a range request cannot restore stale outlines",** is older than this branch. Repeated alone it failed 2 of 15 here and 5 of 40 on a copy of the starting commit `ebc1394`, at loads of 42 to 55. It counts the outlines once, while the view is still zooming out at a scale of about 37, where outlines belong. In 30 runs of a temporary copy that kept counting, the number was 0 every time once the zoom had ended. So the map is right and the test should wait for the zoom. I did not change it.

For the earlier work order `forge-fetch-short-read`: this is its whole check, and the full build it asks for is under criterion 7.

### 2. The names and their nearest proteins

`python3 tools/check_name_places.py <release folder>` reads only the published files and shares no code with the rule. For each of the 117 names it counts how many of the 25 nearest placed dots are the group's own.

```
before (c0f0aaaa…): 117 names; at least 20 own: 66; 13 or more: 76; none: 30; fewest: 0
after  (73913b2d…): 117 names; at least 20 own: 114; 13 or more: 117; none: 0; fewest: 14
```

106 names now have all 25. 62 improved, 55 stayed the same, none got worse. The three under 20 are the cytidine and deoxycytidylate deaminase family (15), the SPATA31 family (14 of its 17 proteins) and the dynein heavy chain family (15 of its 16). The sample has 21 names, each on one of its own proteins, fewest 1, because its groups are small.

Pictures before and after are in [`docs/build/visuals/names-search-updates/`](../visuals/names-search-updates/README.md). One side effect: a name's backing hides the dots beneath it, and those are now some of the dots it names, as at Olfaction and T cell receptor. Zooming in uncovers them.

Every name's two counts are in [the third table](../visuals/names-search-updates/tables.md#each-names-own-proteins-among-its-25-nearest-dots).

### 3. Everyday names

[The table](../visuals/names-search-updates/tables.md#everyday-names) has 97 names with the first result and the reason the reader sees, on the final edition and code. All 20 required names give the protein the order asks for. Among the rest: bradykinin gives KNG1, substance P TAC1, angiotensin II AGT, beta-endorphin and alpha-MSH POMC, endostatin COL18A1, angiostatin PLG, TGF-beta-1 TGFB1, SMN SMN1, actin ACTB, collagen COL1A1, integrin ITGA1. For ubiquitin, UBD comes first by its own name, then UBB, UBC, UBA52 and RPS27A, which contain it.

**Shared names.** Every carrier is listed first, as counted from the Parquet tables alone:

- PSA: 11 match, 3 carry the name: NPEPPS (UniProt gene name, UniProt protein name, HGNC alias); KLK3 (UniProt protein name, HGNC alias); PSAT1 (UniProt gene name, HGNC alias)
- p38: 17 match, 7 carry the name: MAPK14 (HGNC alias); AIMP2 (HGNC alias); AHSA1 (UniProt protein name, HGNC alias); CRK (UniProt protein name); GRAP2 (UniProt protein name); RNF19A (UniProt protein name); POLDIP2 (UniProt protein name)
- p21: 27 match, 3 carry the name: CDKN1A (UniProt protein name, HGNC alias); TCEAL1 (HGNC alias); NSG1 (HGNC alias)
- HIF1: 7 match, 2 carry the name: HIF1A (HGNC alias); SETD2 (UniProt gene name)

**The order inside a rank and the count.** The first eight for 22 such names are in [the second table](../visuals/names-search-updates/tables.md#the-first-eight-for-names-many-proteins-match). A list that is cut says so: "First 8 of 469 matching proteins".

**Two-letter names of retroviral parts.** The first protein found only by a part's name is number 342 of 570 for "TM", 66 of 3,139 for "SU", 75 of 16,193 for "IN" and 37 of 818 for "RT". Symbols that begin with the letters come before them.

**The seven names of several words** all bring their proteins into the eight. For "tau protein", MAPT is fifth: four kinases are recorded as "Tau protein kinase", which begins with the words as typed, while MAPT's name has them the other way round, "Microtubule-associated protein tau".

**Nothing that came first moved down.** 3,712 queries (one in 60 of all other names; symbols, full names, first two words and three letters of one protein in 40; and the names above) were run on `710ca0e` and the final code: no first result changed. Later results changed for 98, by additions at the end or by the part-before-longer-word rule.

### 4. The other-names file

- **Size:** 2,030,113 bytes, 655,066 gzipped, 97,908 names (sample: 24,088 and 8,906). The names of parts are 20 KB of that gzipped.
- **Not requested before a search:** in the pictures' run the browser asked for it 0 times before a search and once after. The browser test `finds a protein by another name, says so, and reads those names only for a search` holds it.
- **First map frame:** 30,904 manifest + 160,611 points = 191,515 of 200,000 bytes.
- **Search time, `measure-search.ts`** on the final code, 77 queries of 20 runs each, by the median of each query:

| Run | Load | Median | 95th percentile | Slowest query |
|---|---|---|---|---|
| 1 | 36 | 2.7 ms | 11.7 ms | 12.5 ms ("1") |
| 2 | 33 | 2.2 ms | 5.8 ms | 21.8 ms ("P00533"; the slowest single search was 26.4 ms) |

In run 1 one single search of 1,540 took 262 ms, when the Mac was busy with something else. The load did not fall below 29 while I measured. The index is built once, in 150 to 180 ms.

- **Old and new, in turn, on the same 83 keystrokes** (eleven names typed letter by letter, 22 counted runs each, load 29 to 37):

| Code | Median | Slowest | One and two letters | "c" | "beta" | "GABA receptor" |
|---|---|---|---|---|---|---|
| `71e5ede` | 10.3 ms | 13.3 ms | 10.8 ms | 9.9 | 10.0 | 8.9 |
| `710ca0e` | 14.5 ms | 24.1 ms | 16.7 ms | 20.4 | 14.1 | 12.7 |
| final | 2.5 ms | 10.0 ms | 5.2 ms | 6.3 | 2.4 | 4.3 |

### 5. The update, rehearsed

Input: the pinned file relabelled "UniProt 2026_05 of 02-Dec-2026" with five entries removed (A0A087WWS6, Q6RFH5, Q8NA58, Q92888, Q9P035) and one residue of Q9H5J4 changed, 20,424 proteins. It ran in a scratch copy with its own cache and lock; none of it is in the repository.

| Command (`uv run --frozen python -m forge …`) | Exit | Time | Last lines |
|---|---|---|---|
| `build --profile full` with stale results | 1 | 3 s | names the three `derive` commands to run |
| `derive projection` | 0 | 1,209 s | `projection.npy`, 524,416 bytes, `367a99fc1057…` |
| `derive map` | 0 | 6,683 s | t-SNE, 130 groups, 1,069,995 bytes, `444ca89df024…` |
| `derive supplement` | 0 | 68 s | 94 kept, 0 fetched, 1 dropped (A0A087WWS6), 3 not offered (O94854, P49895, Q9NS40) |
| `build --profile full` | 0 | 603 s | 20,319 proteins placed; "113 names; at least 20 own: 109; 13 or more: 113; none: 0; fewest: 14" |
| cut the sample again | 0 | 96 s | |
| `build --profile sample` | 0 | 14 s | |

About 2 h 25 min, on a Mac whose load reached 350. The commands are in [the runbook](../../runbooks/uniprot-refresh.md).

**Stop 1, a version that disagrees.** "uniprot: the lock says 2026_06, but uniprot_keywords says it is from 2026_05 … ../build/tables/full was left as it was". Exit 1 after 8 s; all 122 hashes as before.

**Stop 2, a failed build.** "count equals what UniProt reports … 20424 proteins, but … reports 20425". Exit 1 after 13 s; all hashes as before; the report is in `full-failed/`.

- `derive supplement` first failed with a certificate error, because this Mac's Python has no root certificates. With `SSL_CERT_FILE=/etc/ssl/cert.pem` it ran. The runbook says so.
- With today's locks it reproduced the pinned supplement byte for byte (`57cc1fdf1d65…`, 95 kept, 0 fetched).
- The tests on the rehearsal's data gave 3 failures and 328 passes. All three were tests that assumed today's data; `989eff7` fixed them, and their file then passed.
- Not rehearsed: `lock refresh`, because there is no newer release, and the browser tests on the new sample.

### 6. The download

Both faults are fixed and tested, and the demonstration is in [`forge-fetch-short-read.md`](forge-fetch-short-read.md). `pytest -q src/forge/pipeline/test_fetch.py` printed `20 passed`. A server on 127.0.0.1 that hung up twice during a 40,000,000-byte file ended in a file with the locked SHA-256. The lock now names the archive's `v6/` address; `HEAD` requests on 21 December gave the same size, date and `ETag` at both addresses.

### 7. Both editions

Both were built twice into empty stage caches, one after the other, at `710ca0e`. No Forge source has changed since.

| Build | Full | Sample | Load |
|---|---|---|---|
| 1 | exit 0, 463 s, 0 stages cached | exit 0, 6 s | 29 |
| 2 | exit 0, 419 s, 0 stages cached | exit 0, 7 s | 27 |

```
full: both builds give the same bytes
sample: both builds give the same bytes
full: all 123 files match the macOS SHA-256 inventory
sample: all 44 files match the macOS SHA-256 inventory
```

The manifests are `73913b2dc0ec…` (full) and `a43e43ec2614…` (sample). They replace the two of `71e5ede` in `REVIEWED_EDITIONS`, which were never pushed.

**What differs from `71e5ede`,** in both editions: `other_names` and the new `part_names`, the check report, the other-names file and the two manifests. The other 117 files (full) and 38 (sample) are the same. Against the previous published editions the release changed `groups`, added `closest`, `closest-pack` and `other-names`, and kept its other 89 and 10 files.

**Links.** Both steps of the walkthrough open from links to `e32a941a…`, `c0f0aaaa…` and both new editions. Each read the manifest it named with status 200, and there were no page errors.

### 8. Mutations

Each was applied to the source, run, and restored byte for byte.

| Mutation | What failed |
|---|---|
| A name's point put back to the members' mean | `test_two_islands_with_another_group_between_them_put_the_name_on_the_larger` |
| A shared name shows one protein | `lists every protein that carries a shared name` |
| The other names shifted by one row | `test_the_other_names_file_holds_each_proteins_own_names_in_row_order` |
| The names file fetched when the page loads | browser test `finds a protein by another name, says so, and reads those names only for a search`: expected 0 requests before the search, received 1 |
| The version check removed | `test_a_file_of_another_release_than_the_lock_says_is_a_problem` |
| A failed build deletes the last good tables | `test_a_failed_build_leaves_the_last_good_tables_and_release_as_they_were` |
| A continued download does not check the file | `test_a_host_that_ignores_if_range_cannot_splice_two_files` |
| A failed write is retried | `test_a_full_disk_is_reported_as_one_and_not_tried_again` |
| UniProt's newest entry not compared with the release's date | `test_entries_of_another_release_are_refused` |
| The reader accepts a name off its protein | `refuses one that stands on nobody's position` |
| The reader accepts a name on another group's protein | `refuses one that stands on a protein outside the group` |
| `groups/1` refused | `still opens an older edition, where the name stands on the mean` |
| Shorter symbol first removed | `puts a shorter symbol first within a rank, whatever the accession` |
| Greek letters not spelled out | `reads Greek letters as their names` |
| Candidates for the ten closest cut without a margin | `test_every_list_is_the_exact_order_of_whole_number_cosines` |
| The ten closest shifted by one row | the build's own check stopped the sample build that the tests share |
| A part's name shown as "also called" (app) | browser test `says that a protein contains a part, and does not call it by the part's name` |
| A part's name returned as the protein's own (search) | `finds the protein that holds the part first, and says the name is a part's` |
| Parts mixed into the protein's names (parser) | `test_names_of_parts_are_…`, and the new check on the sequence |
| A part's name credited to the wrong kind (names stage) | `test_a_parts_name_is_credited_to_the_part_and_not_to_the_protein` |
| The old order: no members of a family | `puts the members of a family before what only begins with its name` |
| The old order: a name's beginning counts no more than its middle | the same, and 2 more |
| The old order: equal lengths by accession | `reads the numbers in symbols of one length as numbers`, and 1 more |
| A shared name ordered without regard to the symbol | `puts a protein whose symbol is a member of a shared name before the others` |
| The count left out when the list is cut | browser test `shows how many proteins match when the list is cut short` |
| **The rule for several words taken out** | 4 tests, first `finds a name with another word between them, and shows which name it is` |
| Its words taken from different names of one protein | `finds them in any order, but only within one name`, and 1 more |
| A word of one or two letters may start any longer word | `takes one or two letters only as a word, or before a number` |
| Whole words and beginnings of words count alike | `puts whole words before the start of longer ones`, and 1 more |
| A hyphen taken as a space | `takes words joined by a hyphen as one name, which nothing here has` |
| A part's whole word after longer words of other names | `puts a whole word of a part's name before a longer word of another name` |
| One letter: what is not ranked is not counted | `counts every match, though it only ranks those that can be shown` |

The browser mutation for the page load needed care. On this busy machine the test first failed while waiting for the first frame, with the mutation and without it, which proves nothing. With longer waits, in a config that was never committed, it failed on the request count with the mutation and passed without it.

### 9. Tree and commits

`git status --short` prints nothing. The branch has 37 commits since `ebc1394` and before this report. The first two come from the merged download branch, which is untouched. No remote branch contains them. They are listed [here](../visuals/names-search-updates/tables.md#commits).

## What was built

- **Names.** `forge/src/forge/atlas/places.py` picks the place, `groups/2` carries it, a build check counts it again in SQL, and the reader refuses a name that is not exactly on a protein of its group. The map draws it there.
- **Other names.** `forge/src/forge/identity/other_names.py` gathers them, each with the records that give it. The app fetches the file when the reader first goes to the search field. A result found by one reads "also called HER2", with "Curated" and its sources.
- **Names of parts.** The parser now reads UniProt's `component` and `domain` into a table of their own, `part_names`: 1,373 cut products and 177 included domains on 740 proteins, 2,679 names. They have two sources marked as naming a part, and a result reads "contains Bradykinin", "Curated · UniProt cut product". `proteins.alternative_names` is unchanged. A new build check compares each cut product with the chains and peptides UniProt marks on the same sequence: 1,372 of 1,373 agree, and the exception is TAC1's "Neuropeptide gamma". It fails above 1 in 20.
- **The search.** `packages/query/src/search.ts` was rewritten. Its first comment lists the ranks and the reason for each.
- **The count.** "First 8 of 469 matching proteins" stands above a list that is cut. It gives up its line where a phone's keyboard leaves room for less than two results.
- **Updates.** `forge derive projection`, `map` and `supplement` run from the lock alone. The version on screen comes from the lock and is compared with the files. A build replaces a release whole or leaves it alone, and reports a failure in `<out>-failed`. The runbook is [`docs/runbooks/uniprot-refresh.md`](../../runbooks/uniprot-refresh.md).
- **The ten closest.** `closest-1.md`, two files, a reader that fetches one 15 KB block, and tests. No screen shows it.
- **A counting script.** `tools/check_name_places.py` reads only the published files.

## Decisions the order left open

- **Where a name stands.** On the member with the most of its own group among the 25 nearest proteins; then the most among as many neighbours as the group has members, which prefers the largest island; then the middle of that island; then the first accession. Distances are compared as whole numbers, so macOS and Linux cannot differ.
- **One place for each group.** Naming every island would show one name several times, and a reader could take them for different groups.
- **`centre` is gone from the file.** Nothing else read it, and it is not a place that means anything.
- **Small groups.** A group of fewer than 13 cannot have 13 of its own nearby. The build holds it only to standing on one of its own proteins.
- **All other names go in,** at 655 KB gzipped, because the file is fetched only for a search. Without the parts, names of up to 12 characters would be 285 KB, up to 20, 336 KB, up to 30, 430 KB, and all of them 635 KB. The longer names are the ones pasted from papers.
- **Ranking: how well the words match decides, and only then the symbol.** What was typed comes before the same without punctuation, because "P-gp" is ABCB1 and PGP is another protein's symbol. Then come symbols that begin so, names that are a member of what was typed, whole words before longer ones, and the start of a name before its middle.
- **A member of a family** is a name that is the query and then only says which one: a comma, or numbers, letters, Greek letters and words such as "subunit" and "light chain". So "Collagen alpha-1(I) chain" is a collagen and "Collagenase 3" is not. No family is listed in the code.
- **A shared name.** First the protein whose symbol is a member of the name (SMN1 for "SMN"), then the number of sources that give it plus the names built on it (MAPK14 is also "p38alpha").
- **"Contains", not "also called",** is right for both kinds of part. UniProt's `domain` is labelled "included domain" and not "included enzyme", because some, such as the retroviral surface protein, are not enzymes.
- **Several words.** Your suggestion, with three limits. They must be typed with a space, because the hyphen in "alpha-SMA" led to SGTA. One must have three characters. A number is never the start of a longer number. It is tried only on proteins that nothing else matched.
- **Names spaced differently** match too, after every match of whole words or beginnings of words: "LC3B" finds "LC3 B" and "cyclinB1" finds "cyclin-B1".
- **One small change outside the listed files.** `packages/protocol/src/release-transfer.ts` lists the files stored gzipped. `other-names` had to join it.
- **No decision record was needed.** Decision 12 stands as written.

## What a reader still cannot find

- **Nothing at all:** alpha-SMA (ACTA2), RORγt and RORgt (RORC), hTERT (TERT), pro-insulin (INS), and British spellings such as "haemoglobin subunit beta". No pinned source gives them.
- **Other proteins but not the right one:** "EGF receptor" lists nine with "EGF-like" in a name, and not EGFR. "VEGF receptor", "FGF receptor", "PDGF receptor" and "estrogen receptor alpha" behave the same way, because the records spell the factor out or give the name without its last word.
- LC3B, which you met, is now found, by the rule for spacing.
- Links to editions older than this step have no other names, so there "p53" gives PERP first, whose name begins with it, and not TP53.

No nickname was typed in to cover them.

## For the lead

- `derived.lock.json` still holds the commands that computed today's results, two of which name an option that no longer exists. That is a record of what was run. The next update writes the new ones.
- UniProt steps 1 and 2 of the runbook, the downloads, were not rehearsed, because there is no newer release.
- The licence check stops every build from 25 May 2027. The runbook says what to do.
- **For the step that steadies the browser tests:** `map-shapes.spec.ts:92` reads its count before the zoom has ended, on `ebc1394` too. Waiting for the settled view, as other tests do, should be enough.

## What was learned

- **A quicker look can be slower.** Walking the proteins in the order of their symbols saved a sort and doubled the time, because it jumps about in memory. One look at a single text per protein cut it from 14.5 to 3.0 ms.
- **A shortcut needs the long way beside it.** Counting one-letter matches without ranking them gave a wrong total for "c-". Comparing it with the unlimited list found that before any test did.
- **Look at what a rule finds, not only at what it should find.** The rule for several words brought in the names that were asked for, and SGTA for "alpha-SMA".
- **The rehearsal found what the tests did not.** The new stage's checks read two tables it had not declared. Every whole build passed, because there the tables are always present; computing the projection again stopped after eight minutes. A test now runs the same stages on the sample in seconds.
- The first refusal in the rehearsal told the lead to use "the command in its provenance", which no longer existed. It now names the command, and a test checks that the command exists.
- A mean is not a member. Thirty names stood among strangers because the middle of a ring is empty.
- A failing test proves nothing until it fails for the right reason.
