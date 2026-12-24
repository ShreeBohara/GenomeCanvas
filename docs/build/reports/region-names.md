STATUS: DONE
8 of 8 exit criteria passed. Branch `worktree-agent-aa9c6edbab32c7fbd`; the last commit before this report is `8116ef3`. Nothing was pushed.

In the full edition, 117 of the 135 groups now have a name. No two names are the same, and none is one of the 28 broad terms the rule excludes. Before this step, 127 groups had names but only 105 were distinct: Signal named five groups, Transmembrane helix four, and Coiled coil and olfactory receptor activity three each. At 1440×900 the whole map now shows DNA-binding transcription factor activity, S-adenosyl-L-methionine, Krueppel C2H2-type zinc-finger protein family, EGF-like domain, Olfaction, TPR repeat, Endoplasmic reticulum membrane, RNA-binding, Ribonucleoprotein, T cell receptor, Keratin, ANK repeat and Adaptive immunity. Every name keeps its vocabulary term, identifier, count, fold enrichment, p and q-values and its wording in the release. The groups table and the protein panel show where each name comes from. No position or membership changed. In both editions every file other than the groups file, the manifests, the checks record and the two group tables is byte-identical to the previous build.

## Exit criteria

### 1. Every check

`export COREPACK_ENABLE_DOWNLOAD_PROMPT=0 GC_DEV_PORT=5181 GC_PREVIEW_PORT=4181; corepack pnpm check:all` exited 0. Its parts printed: Biome "Checked 207 files … No fixes applied."; unit tests passed in every package (protocol 113, engine 51, ui 22, query 146, web 154); "First-load JavaScript: 118.2 KB gzip, within the 150.0 KB budget."; ruff "All checks passed!"; mypy "Success: no issues found in 94 source files"; pytest "272 passed in 33.86s"; "dictionary.md is up to date"; the sample build "checks: 61 passed, 0 failed", among them "groups: names follow the naming rule (21 of 85 groups named; no name is a broad term, no two groups share one, and no group would rather hold a name another group holds less well)"; and the browser tests "120 passed (53.6s)". The run before the reason fix ended the same way, with "120 passed (1.0m)".

### 2. The 135 groups

The table of all 135 full-edition groups is at the end of this report, under [All 135 groups of the full edition](#all-135-groups-of-the-full-edition). It gives each group's old name and new name. For each named group it also gives the vocabulary's term and identifier, the term's rank among the group's significant terms, its share of members, its q-value and its wording. For each unnamed group it says why. I generated the table from the built files: the old names from the previous reviewed full edition, the new ones from this build. No regions were added (see [A coarser level](#a-coarser-level)).

In numbers: 54 names are unchanged, 33 changed only in capitalisation and 8 are reworded. In 22 groups the name is a different term, because the old term was broad or fitted another group better. 10 groups lost a name and 8 groups have no name in either edition.

### 3. No shared name and no broad name, enforced on the built release

`test_the_built_full_release_names_its_groups_by_the_rule` (`forge/src/forge/atlas/test_atlas_build.py`) reads the built full edition. It requires `groups/1` in both the manifest and the file, and exactly 135 groups. It then reads the file the way an outsider would, using only the file's own rule block, and fails on any of these:

- two names that are the same when case, hyphens and spacing are ignored;
- a name whose identifier is one of the rule's broad terms;
- a label that differs from the name's text;
- a name carried by fewer than a fifth of the group's members;
- a shown text that does not follow from the term by the stated wording.

`cd forge && uv run --locked pytest -q src/forge/atlas/test_atlas_build.py -k full_release_names` printed `1 passed`. The test does not skip, because `build/release/atlas-full` is present in this worktree. The sample's release has the same test.

The build checks the same properties independently. The check "groups: names follow the naming rule" stops the build on a failure, and the full build printed "117 of 135 groups named; no name is a broad term, no two groups share one, and no group would rather hold a name another group holds less well". The reader refuses a file with a shared name, a broad name or a name below the minimum share.

### 4. The new and the previous groups versions

The reader reads `groups/1` and `groups/0` (`packages/query/src/groups.test.ts`, 19 tests).

- **`groups/0`.** The tests read the label as the verbatim name of its listed term, refuse a label with no term behind it, and load a whole older release whose manifest declares `groups/0` through `loadRelease`.
- **`groups/1`.** The tests read the name's evidence, a reworded name with its reason, a capitalised name and an unnamed group.
- **Format.** The tests refuse an unknown `groups/2` and a document whose format disagrees with the manifest. `manifest.test.ts` reads manifests that declare either version.

The four existing retained-edition browser tests in `e2e/retained-edition.spec.ts` passed inside `check:e2e`.

I also opened the real previous edition. Those tests do not cover it, because they use the sample built here. I copied the previous reviewed full edition (manifest `73feecd1…`) from the main checkout's build into scratch storage; all 91 of its files matched its recorded inventory. I loaded it into local release storage and served the app with `vite preview` on port 4181. Headless Chromium then opened `/?trail=p53-titin&step=titin&release=73feecd173e6f1b19bbb089f8134ecd261079a71f91ab007d95520a4c780e192`. It loaded the archived manifest and `groups.6a6ae2610fab2446.json` (`groups/0`), showed "Why titin has no position", drew 127 names including Signal, and had no page error. The same link pinned to the edition built at `645f9f6` (`4cbb0fcd…`) loaded `groups/1` and drew 117 names, with no Signal among them.

### 5. Pictures

The pictures are in `docs/build/visuals/region-names/`, and its README lists every view and every name shown. They are WebP files in the light theme, at 1440×900 and 375×812, of the real full map. The before and after shots use the same camera. The candidate coarser regions are drawn over the real map. The text views are in both themes. `apps/web/scripts/capture-region-names.mjs` made them with headless Chromium against a local preview only.

### 6. Rebuilt and recorded

- **Builds.** Both editions were rebuilt with every check passing. The sample was built offline. The full edition was built from the existing caches: 243.8 s wall time and a 1,955 MB peak for the first rebuild, then 411.1 s and 2,672 MB for the final one after the reason fix, on a host shared with other agents.
- **Determinism.** On the final code, two sample builds from empty scratch caches (3.2 and 3.3 s, 361 and 362 MB) wrote identical bytes for all 26 table files and all 12 atlas files. Those bytes equal the worktree's sample edition.
- **What changed.** Before re-recording, `python3 tools/check_release_bytes.py full` and `... sample` each exited 1 with the same six differences per edition: the groups file, the manifest, the tables' checks record, `group_terms`, `groups` and the tables' manifest. Each inventory then changed in exactly those six lines. After the reason fix, the next comparison differed only in the groups file and the two manifests, and I re-recorded again.
- **After.** `python3 tools/check_release_bytes.py sample` printed "sample: all 38 files match the macOS SHA-256 inventory" and "First map frame: 15763 manifest + 1816 point bytes = 17579 / 200000". `... full` printed "full: all 117 files match the macOS SHA-256 inventory" and "First map frame: 30383 manifest + 160611 point bytes = 190994 / 200000". The first frame is unchanged.
- **New manifests.** The new sample manifest is `e32a941ab555a5f47465ceb5f26c72b9d8058b2ad9bc24815e4c5822b9ef106c` and the new full one is `c0f0aaaa67ccc743479ec6cc8062fa52822149f7912f8d4e535f6989d8466f52`. Both are added to the walkthrough's reviewed editions. The walkthrough's evidence files are unchanged, and its browser tests pin the built sample's digest.
- **Size.** The full groups file grew from 131,739 to 179,255 bytes, and from 35,176 to 39,826 bytes at gzip level 9. It arrives with the names, after the map is drawn.

### 7. Mutations

I broke each one, ran the tests, restored the file byte for byte (checked with `cmp` against a copy) and saw the tests pass again.

1. **A generic term allowed back in.**
   - I removed Signal (KW-0732) from the broad terms. Three tests in `test_names.py` failed: `test_a_broad_term_is_passed_over_for_the_next_one`, `test_a_group_with_only_broad_terms_or_none_has_no_name` and `test_unstable_finds_each_way_a_set_of_names_can_break_the_rule`.
   - I bypassed the broad filter inside `name_groups`. Three failed, including `test_names_in_random_worlds_always_keep_the_rule`.
   - I wrote "Signal" as group 7's name into the built full groups file. `test_the_built_full_release_names_its_groups_by_the_rule` failed with `["group 7: 'S...a broad term"] == []`.
2. **A duplicate name allowed.**
   - I keyed each claim to a name by group, so two groups could hold one name. Five tests in `test_names.py` failed: `test_a_shared_name_goes_to_the_group_more_of_whose_members_carry_it`, `test_equal_shares_go_to_the_smaller_p_value_then_the_lower_group`, `test_names_that_differ_only_in_case_hyphens_or_spacing_are_the_same_name`, `test_a_displaced_group_takes_its_next_name_and_may_displace_another` and `test_names_in_random_worlds_always_keep_the_rule`.
   - I disabled the reader's duplicate check. "refuses two groups under one name, whatever the case and hyphens" failed (1 of 146).
3. **The source term dropped from the data.** `release.py` no longer wrote the name's `term`. `test_the_sample_release_names_its_groups_by_the_rule` failed with `KeyError: 'term'`.
4. **The old groups version refused by the reader.** I removed `groups/0` from the formats the reader knows. Six tests failed, 140 passed. Among them were "reads the label as a verbatim name with the numbers of the term behind it", "loads a whole older release whose manifest declares groups/0" and the manifest test "reads an edition whose groups file is groups/0".
5. **The minimum share ignored.**
   - I let a significant term label a group however few members carry it. `test_groups.py::test_a_significant_term_shared_by_under_a_fifth_of_the_group_is_not_its_label` failed.
   - I disabled the reader's coverage check. "refuses a name fewer than a fifth of the members carry" failed.
6. **The groups stage naming each group by its first term, as the earlier rule did.**
   - The sample's release test still passed. Compared from the built files, the two rules pick the same term for each of the sample's 21 named groups, so the mutated stage wrote the same names.
   - On the whole proteome the stage's check is what stops it. Run on the full tables with the earlier rule's names, the check failed with "43 name(s) that break the naming rule", beginning with group 5 'Phosphoprotein', group 6 'Coiled coil' and group 7 'Signal' as broad terms.
   - So the check would not go untested, I added `test_the_naming_check_refuses_each_way_a_stage_could_break_the_rule`. It feeds the check three breakages built from the sample's own tables: a broad name, a shared name, and a named group left unnamed.
7. **The stage's check no longer compares names with the rule.** That new test failed with `assert "group 24: 'Nucleus' is a broad term" in ()`.

### 8. Tree and commits

`git status --short` prints nothing. The commits on the branch since `c638f48`:

```text
8116ef3 Correct the reason given for the tetraspanin rewording
645f9f6 Add pictures of the new names on the full map
755e4ba Document groups/1 and how groups are named
58915ef Write groups/1: readable names with their evidence
b5c8d27 Read groups/1 beside groups/0 and show a name's evidence
69f21b0 Add a naming rule that passes over broad terms
```

This report is committed on top of them.

The worktree started at `33b521e`, behind the starting point the lead gave. I fast-forwarded it to `c638f48` with `git merge --ff-only` before any change.

## What was built

- **The rule** (`forge/src/forge/atlas/names.py`, 12 tests in `test_names.py`). It has three parts: the broad terms, the deferred-acceptance assignment that keeps names distinct, and the wording (capitalisation and the rewording table). A property check, `unstable`, finds every way a set of names can break the rule, without rerunning the rule.
- **The groups stage** (`stage.py`, version 2). It writes the name's term, identifier, vocabulary and wording into the `groups` table (new columns `label_term`, curated, and `label_wording`, pipeline). It runs three new checks: ranks follow the tests, names follow the rule, and every broad term and rewording found in the release is spelled as its vocabulary spells it.
- **`groups/1`** (`release.py`, documented in `docs/formats/groups-1.md`). For each group it gives `label`, a `name` with text, wording, term, identifier, vocabulary, rank, count, fold, p and q, and up to five listed terms. Each listed term carries `broad` and `names_group`, the group whose name it is. The file also holds the whole rule: thresholds, the 28 broad terms with reasons and the 9 rewordings with reasons. The release format document and the data dictionary are updated, and "Reading the map" explains the three rules and the 18 unnamed groups.
- **The reader** (`packages/query/src/groups.ts`). It reads both versions. `Group.label` carries the shown name, and `Group.name` and `Group.terms` carry the evidence.
- **The app** (`groups-table.tsx`, `focused.tsx`, wording only, no layout).
  - **Groups table.** It lists the name's annotation first. Any annotation that ranked above it is marked "too broad to name a group" or "already the name of a group it fits better". A reworded name says "Shortened from" and gives the term.
  - **Protein panel.** It says "Its group's name: …". The line below says the name is a curated annotation chosen by a rule GenomeCanvas proposes, quotes the vocabulary's term when the wording is GenomeCanvas's, and says the name does not describe every member.
  - **Unnamed groups.** These say "In a group without a name" and that no annotation passes the naming rule, so the group has no name rather than a vague one.

## Decisions the order left open

### The naming rule

The statistics are unchanged: hypergeometric tests with Benjamini–Hochberg q ≤ 0.01, fold enrichment ≥ 2, at least 3 members, and at least a fifth of the group's members. Within a group, terms are ordered by significance. The rule changes only which of those terms becomes the name.

1. **Broad terms never name a group.** The 28 terms are a committed list keyed by identifier, each with its reason. They fall into five kinds:
   - compartments and bindings carried by at least a fifth of all placed proteins;
   - modifications;
   - sequence features;
   - GO's catch-alls for membrane, nucleoplasm and exosome surveys;
   - Disease variant and identical protein binding.

   I chose a reviewed list over a threshold computed at build time, because a computed threshold would move with each release and change names silently. The table under [For the biologist's review](#for-the-biologists-review) gives each term's share of the placed proteins.
2. **A name belongs to one group.** Groups ask for their terms in significance order. A contested name goes to the group in which a larger share of members carry it; ties go to the smaller p-value, then the lower group number. A group that loses a name asks for its next term. This is deferred acceptance, so the outcome is stable: no group would rather hold a name that another group holds with a smaller share. Names are compared with case, hyphens and spacing ignored, so GO's "RNA binding" and the keyword "RNA-binding" count as the same name.
3. **Capitalisation.** When the first word is all lower case, its first letter is capitalised, which changed 33 names. Words with capitals inside, such as mRNA, are left alone, which is why group 31 is "mRNA processing". The data records the wording as `capitalised`.
4. **A group with nothing left stays unnamed** (see [Unnamed groups](#unnamed-groups)).

I tried ranking family and function terms ahead of ligand and modification keywords, and rejected it.

- **What it would change.** Of the 117 names, 38 are protein families, 23 are GO terms and 56 are UniProt keywords: 17 molecular function, 11 domain, 11 biological process, 9 cellular component, 6 ligand and 2 modification.
  - Moving ligands last would rename six groups, all at lower coverage:
    - 1, Methyltransferase, 111 of 539;
    - 55, Fatty acid metabolism, 49 of 162;
    - 68, ATP hydrolysis activity, 45 of 122;
    - 75, GTPase activity, 63 of 112;
    - 104, Oxidoreductase, 43 of 59;
    - 109, Carbohydrate binding, 15 of 50.
  - Moving modifications last too would rename three more: 61, Secreted, 129 of 148; 72, Cytokine, 51 of 114; and 89, Protease inhibitor, 18 of 78.
- **Why I rejected it.**
  - UniProt's keyword categories do not carry across vocabularies. GO's "GTP binding" counts as a function while the keyword GTP-binding counts as a ligand, so the tiers would rank the same fact two ways.
  - The coverage cost is real. Lectin is carried by 90% of group 109 and Carbohydrate binding by 30%; Nucleotide-binding by 75% of group 68 and ATP hydrolysis activity by 37%.
  - The one clear gain would be group 1 as Methyltransferase rather than S-adenosyl-L-methionine, at the same 21% share. I have left that for the biologist below.

### Wording

There are nine rewordings in a committed table. Each is keyed by identifier, gives its reason and only deletes words; a test checks the deletion. Eight are used in the full edition and one, the calcium channel family, only in the sample. They remove:

- Transporter Classification numbers;
- abbreviations that repeat the words before them;
- TRAFAC class;
- the qualifier after the comma in GO:0000981;
- TM4SF, another name for the tetraspanins.

The release keeps the vocabulary's term and identifier beside every reworded name, and the screen shows "Shortened from …".

### A coarser level

I tried it and did not add it. I merged the 135 groups into regions by Ward's criterion on the groups' centres, weighted by size, and named each region by the same rule over its members.

- **At 12 regions.**
  - Three regions, 7,166 proteins (35% of the map), had no name.
  - The named regions mixed unrelated groups. The Krueppel region held the keratin and intermediate filament groups; the Transferase region held ion channels, the mitochondrial matrix and cytochrome P450s.
  - Several names were carried by about a quarter of members: Transferase 24%, Cytoskeleton 24%, Mitochondrion 25%.
- **At 8 and 16 regions.** At 8, 9,125 proteins were unnamed. At 16, 6,161 were unnamed and 8 of the 13 names were carried by fewer than 30% of members.

Drawn on the real map (`regions-candidate-*.webp`), the region names were vaguer than the 13 group names the desktop overview already shows. The map keeps one level of names.

### Unnamed groups

They stay unnamed. Of the 18 unnamed groups:

- in eight (2, 3, 9, 18, 21, 26, 42 and 49) nothing passes the test;
- in five (11, 16, 33, 44 and 45) only broad annotations pass;
- in five (6, 27, 51, 54 and 60) every passing annotation names a group it fits better.

A weaker name would therefore be a term that fails the test, a broad term back on the map, or a second copy of another group's name. On screen an unnamed group says why it has none. The groups table lists what passed and why it was passed over.

## For the biologist's review

The rewordings (`PROJECT.md` section 9):

| Vocabulary's term | Identifier | GenomeCanvas's wording | Why | Full group | Sample group |
|---|---|---|---|---:|---:|
| calcium channel alpha-1 subunit (TC 1.A.1.11) family | UniProt family | Calcium channel alpha-1 subunit family | drops the Transporter Classification number, an identifier rather than words | — | 131 |
| DNA-binding transcription factor activity, RNA polymerase II-specific | GO:0000981 | DNA-binding transcription factor activity | drops the qualifier after the comma; the shorter phrase is GO's own name for the broader term GO:0003700 | 0 | — |
| Fatty-acid binding protein (FABP) family | UniProt family | Fatty-acid binding protein family | drops the abbreviation in brackets, which repeats the words before it | 111 | — |
| ligand-gated ion channel (TC 1.A.9) family | UniProt family | Ligand-gated ion channel family | drops the Transporter Classification number, an identifier rather than words | 98 | — |
| mitochondrial carrier (TC 2.A.29) family | UniProt family | Mitochondrial carrier family | drops the Transporter Classification number, an identifier rather than words | 88 | — |
| TRAFAC class myosin-kinesin ATPase superfamily | UniProt family | Myosin-kinesin ATPase superfamily | drops TRAFAC class, the name of the wider class of P-loop enzymes it is filed under | 64 | — |
| nucleosome assembly protein (NAP) family | UniProt family | Nucleosome assembly protein family | drops the abbreviation in brackets, which repeats the words before it | 85 | — |
| short-chain dehydrogenases/reductases (SDR) family | UniProt family | Short-chain dehydrogenases/reductases family | drops the abbreviation in brackets, which repeats the words before it | 48 | — |
| tetraspanin (TM4SF) family | UniProt family | Tetraspanin family | drops TM4SF in brackets, another name for the same family (transmembrane 4 superfamily) | 125 | — |

The broad terms, with each one's share of the 20,324 placed proteins in this edition and the number of groups where it passes the test:

| Term | Identifier | Placed proteins with it | Groups where it passes | Why it is too broad |
|---|---|---:|---:|---|
| Phosphoprotein | KW-0597 | 8,313 (41%) | 6 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does |
| Membrane | KW-0472 | 7,708 (38%) | 35 | a compartment or binding carried by at least a fifth of all placed proteins |
| Cytoplasm | KW-0963 | 5,848 (29%) | 17 | a compartment or binding carried by at least a fifth of all placed proteins |
| nucleus | GO:0005634 | 5,755 (28%) | 19 | a compartment or binding carried by at least a fifth of all placed proteins |
| Nucleus | KW-0539 | 5,735 (28%) | 19 | a compartment or binding carried by at least a fifth of all placed proteins |
| Transmembrane | KW-0812 | 5,221 (26%) | 34 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |
| Transmembrane helix | KW-1133 | 5,201 (26%) | 34 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |
| cytoplasm | GO:0005737 | 5,177 (25%) | 19 | a compartment or binding carried by at least a fifth of all placed proteins |
| plasma membrane | GO:0005886 | 5,108 (25%) | 32 | a compartment or binding carried by at least a fifth of all placed proteins |
| Repeat | KW-0677 | 4,944 (24%) | 22 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |
| cytosol | GO:0005829 | 4,832 (24%) | 25 | a compartment or binding carried by at least a fifth of all placed proteins |
| Glycoprotein | KW-0325 | 4,703 (23%) | 36 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does |
| Cell membrane | KW-1003 | 4,101 (20%) | 29 | a compartment or binding carried by at least a fifth of all placed proteins |
| Metal-binding | KW-0479 | 4,070 (20%) | 21 | a compartment or binding carried by at least a fifth of all placed proteins |
| Disease variant | KW-0225 | 3,999 (20%) | 10 | says a variant of the protein is linked to a disease, not what the protein does |
| Disulfide bond | KW-1015 | 3,887 (19%) | 34 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does |
| Signal | KW-0732 | 3,600 (18%) | 28 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |
| nucleoplasm | GO:0005654 | 3,544 (17%) | 19 | most of the nucleus, as broad as the nucleus itself for naming |
| Acetylation | KW-0007 | 3,444 (17%) | 25 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does |
| Ubl conjugation | KW-0832 | 2,789 (14%) | 17 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does |
| membrane | GO:0016020 | 2,664 (13%) | 21 | GO's term for any membrane, as broad as Membrane |
| Coiled coil | KW-0175 | 2,171 (11%) | 17 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |
| extracellular exosome | GO:0070062 | 2,098 (10%) | 25 | found by surveys of vesicle contents, which catch proteins from every compartment |
| Isopeptide bond | KW-1017 | 1,892 (9%) | 17 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does |
| identical protein binding | GO:0042802 | 1,544 (8%) | 9 | says only that a protein binds copies of itself |
| Methylation | KW-0488 | 1,021 (5%) | 7 | a modification found on unrelated proteins of every kind: it says what happens to a protein, not what it does; easily misread as an enzyme that methylates other molecules |
| Transit peptide | KW-0809 | 575 (3%) | 6 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |
| Signal-anchor | KW-0735 | 464 (2%) | 4 | a sequence feature shared by unrelated proteins: it says how a protein is built or where it is sent, not what it is |

Names worth a biologist's look:

- **Near-synonyms.** Group 25 is "Transcription" (KW-0804, 60% of members), group 28 "Transcription regulation" (KW-0805, 69%) and group 73 "Regulation of transcription by RNA polymerase II" (GO:0006357). They are different terms, so the rule allows all three.
- **Ligand or modification names.** These say what a protein binds or what is done to it: S-adenosyl-L-methionine (1), Pyridoxal phosphate (55), Nucleotide-binding (68), GTP-binding (75), FAD (104), Lectin (109), Cleavage on pair of basic residues (61) and GPI-anchor (89). The tier alternative above shows what each would become.
- **Group 0.** Its shortened name, "DNA-binding transcription factor activity", is GO's own name for the broader term GO:0003700. The release keeps GO:0000981 and its full name beside it.
- **Long names.** Seven names are longer than 40 characters; the longest is "Immune response-inhibiting cell surface receptor signaling pathway" (group 120, 66 characters). On a phone the overview places five names, and group 0's is not among them.
- **Thin margins.** Cell membrane (20.2% of placed proteins) and Metal-binding (20.03%) are just above the fifth that their reason gives. The reason would need rewording if a later release dropped them below it.

## Where the data differs from the order

- The previous full edition had 127 names, of which 105 were distinct, not 106. The 22 repeats were spread over 15 names.
- After this step 18 groups are unnamed, against 8 before. The ten groups that lost a name were named by a broad term or by a name another group carries more strongly.

## What we learned

- **The sample could not tell the two rules apart.** In the sample the earlier rule and this one choose the same term for each of the 21 named groups, so a stage that ignored the new rule would write the same names there. The protection had to be a check on the property, and that check needed its own test. I added one after the mutation went unnoticed.
- **A name is not its spelling.** "RNA binding" and "RNA-binding" are one name to a reader. Uniqueness compares a key that ignores case, hyphens and spacing, and the reader uses the same key.
- **Category tiers did not survive contact with the vocabularies.** They looked principled until the same fact appeared as a ligand in one vocabulary and a function in another.
- **The coarser level failed by looking, not by argument.** Merged regions earned generic names, and a third of the map went unnamed.
- **A reason is data too.** I found one committed reason, for the tetraspanin rewording, that was untrue, and corrected it. Because the code fingerprint enters the manifests, that meant rebuilding both editions, re-recording both inventories and replacing both walkthrough pins.
- **Practical notes.**
  - Headless Chromium on macOS draws the WebGL map only with `channel: "chromium"` and `--use-angle=metal --enable-gpu --ignore-gpu-blocklist`.
  - Local release storage (`release:upload --local`) can hold an older edition beside the current one, so a retained link can be tried without any account.

## Ideas outside this order

- A small synonym table could keep near-synonyms such as Transcription and Transcription regulation apart, but that is a new wording decision for the biologist.
- The map screen step could show the vocabulary's term on hover for capitalised and reworded names, and could prefer shorter names on a phone.
- On a phone the groups table's "Proteins" and "Annotations behind the name" headers crowd each other. This was already so before this step.

## For the lead to verify

- **Linux.** Compare both editions on Linux: the CI sample job and the forge-full workflow run `check_release_bytes`.
- **Pins.** Decide whether the two new reviewed-edition pins stay. They are needed for the walkthrough's browser tests on the rebuilt sample.
- **Biologist.** Pass the rewording and broad-term tables to the biologist.
- **Pictures.** They were taken from the edition built at `645f9f6` (`4cbb0fcd…`). The final edition differs from it only in the tetraspanin reason, which no picture shows.

## All 135 groups of the full edition

The vocabulary's term reads "same" when the name is the term verbatim. Rank is the term's place among the group's significant terms that at least a fifth of members carry. q is the Benjamini–Hochberg q-value.

| Group | Proteins | Old name | New name | Vocabulary's term | Identifier | Rank | Members with it | q | Wording |
|---:|---:|---|---|---|---|---:|---:|---|---|
| 0 | 541 | DNA-binding transcription factor activity, RNA polymerase II-specific | DNA-binding transcription factor activity | DNA-binding transcription factor activity, RNA polymerase II-specific | GO:0000981 | 1 | 465 (86%) | below 1e-300 | reworded |
| 1 | 539 | S-adenosyl-L-methionine | S-adenosyl-L-methionine | same | KW-0949 | 1 | 112 (21%) | 2.8e-127 | verbatim |
| 2 | 528 | no name | — nothing passes the test | | | | | | |
| 3 | 446 | no name | — nothing passes the test | | | | | | |
| 4 | 383 | krueppel C2H2-type zinc-finger protein family | Krueppel C2H2-type zinc-finger protein family | krueppel C2H2-type zinc-finger protein family | UniProt family | 1 | 358 (93%) | below 1e-300 | capitalised |
| 5 | 361 | Phosphoprotein | Cell projection | same | KW-0966 | 4 | 94 (26%) | 9.5e-29 | verbatim |
| 6 | 334 | Coiled coil | — what passes names groups it fits better (Cytoskeleton) | | | | | | |
| 7 | 323 | Signal | EGF-like domain | same | KW-0245 | 3 | 129 (40%) | 1.3e-170 | verbatim |
| 8 | 320 | Acetylation | Mitochondrial matrix | mitochondrial matrix | GO:0005759 | 2 | 72 (22%) | 7.9e-51 | capitalised |
| 9 | 305 | no name | — nothing passes the test | | | | | | |
| 10 | 294 | Hydrolase | Hydrolase | same | KW-0378 | 1 | 181 (62%) | 2.7e-110 | verbatim |
| 11 | 291 | Coiled coil | — only broad annotations pass (Coiled coil) | | | | | | |
| 12 | 283 | Cilium | Cilium | same | KW-0969 | 1 | 92 (33%) | 8.6e-87 | verbatim |
| 13 | 280 | Olfaction | Olfaction | same | KW-0552 | 1 | 279 (100%) | below 1e-300 | verbatim |
| 14 | 274 | G protein-coupled receptor 1 family | G protein-coupled receptor 1 family | same | UniProt family | 1 | 265 (97%) | below 1e-300 | verbatim |
| 15 | 272 | RNA binding | Nucleolus | nucleolus | GO:0005730 | 2 | 78 (29%) | 5.6e-50 | capitalised |
| 16 | 268 | Transmembrane helix | — only broad annotations pass (Membrane, Signal, Transmembrane) | | | | | | |
| 17 | 262 | Helicase | Helicase | same | KW-0347 | 1 | 54 (21%) | 5.9e-68 | verbatim |
| 18 | 260 | no name | — nothing passes the test | | | | | | |
| 19 | 259 | Coiled coil | Centrosome | centrosome | GO:0005813 | 2 | 59 (23%) | 3.3e-40 | capitalised |
| 20 | 255 | Hydrolase | Transferase | same | KW-0808 | 5 | 57 (22%) | 7.7e-09 | verbatim |
| 21 | 254 | no name | — nothing passes the test | | | | | | |
| 22 | 252 | WD repeat | WD repeat | same | KW-0853 | 1 | 186 (74%) | 6.7e-316 | verbatim |
| 23 | 251 | Signal-anchor | Golgi apparatus | same | KW-0333 | 2 | 145 (58%) | 3.3e-121 | verbatim |
| 24 | 251 | protein kinase superfamily | Protein kinase superfamily | protein kinase superfamily | UniProt family | 1 | 231 (92%) | below 1e-300 | capitalised |
| 25 | 250 | Transcription regulation | Transcription | same | KW-0804 | 2 | 151 (60%) | 1.2e-72 | verbatim |
| 26 | 250 | no name | — nothing passes the test | | | | | | |
| 27 | 243 | Transport | — what passes names groups it fits better (Transport) | | | | | | |
| 28 | 238 | Transcription regulation | Transcription regulation | same | KW-0805 | 1 | 165 (69%) | 2.2e-95 | verbatim |
| 29 | 233 | TPR repeat | TPR repeat | same | KW-0802 | 1 | 67 (29%) | 1.2e-85 | verbatim |
| 30 | 233 | Zinc-finger | Zinc-finger | same | KW-0863 | 1 | 196 (84%) | 6.1e-166 | verbatim |
| 31 | 229 | RNA binding | mRNA processing | same | KW-0507 | 2 | 96 (42%) | 7.4e-102 | verbatim |
| 32 | 228 | Transmembrane helix | Endoplasmic reticulum membrane | endoplasmic reticulum membrane | GO:0005789 | 3 | 132 (58%) | 2.1e-105 | capitalised |
| 33 | 223 | cytosol | — only broad annotations pass (cytosol, Cytoplasm) | | | | | | |
| 34 | 222 | Signal | Receptor | same | KW-0675 | 5 | 134 (60%) | 9.3e-86 | verbatim |
| 35 | 218 | Ion channel | Ion channel | same | KW-0407 | 1 | 118 (54%) | 4.8e-154 | verbatim |
| 36 | 214 | Chromatin regulator | Chromatin regulator | same | KW-0156 | 1 | 86 (40%) | 2.6e-98 | verbatim |
| 37 | 208 | mitochondrion | Mitochondrion | mitochondrion | GO:0005739 | 1 | 192 (92%) | 1.3e-196 | capitalised |
| 38 | 200 | Immunoglobulin domain | Immunoglobulin domain | same | KW-0393 | 1 | 157 (78%) | 2.3e-187 | verbatim |
| 39 | 198 | major facilitator superfamily | Major facilitator superfamily | major facilitator superfamily | UniProt family | 1 | 72 (36%) | 6.4e-149 | capitalised |
| 40 | 197 | Collagen | Collagen | same | KW-0176 | 1 | 76 (39%) | 2.3e-147 | verbatim |
| 41 | 195 | Transport | Transport | same | KW-0813 | 1 | 182 (93%) | 4.1e-163 | verbatim |
| 42 | 188 | no name | — nothing passes the test | | | | | | |
| 43 | 185 | Transmembrane helix | Ion transport | same | KW-0406 | 7 | 48 (26%) | 4.9e-29 | verbatim |
| 44 | 183 | Acetylation | — only broad annotations pass (Acetylation, Coiled coil) | | | | | | |
| 45 | 178 | Transmembrane | — only broad annotations pass (plasma membrane, Membrane, Transmembrane) | | | | | | |
| 46 | 178 | ubiquitin protein ligase activity | Ubiquitin protein ligase activity | ubiquitin protein ligase activity | GO:0061630 | 1 | 55 (31%) | 1.9e-52 | capitalised |
| 47 | 177 | small GTPase superfamily | Small GTPase superfamily | small GTPase superfamily | UniProt family | 1 | 153 (86%) | below 1e-300 | capitalised |
| 48 | 176 | short-chain dehydrogenases/reductases (SDR) family | Short-chain dehydrogenases/reductases family | short-chain dehydrogenases/reductases (SDR) family | UniProt family | 1 | 53 (30%) | 2.5e-109 | reworded |
| 49 | 170 | no name | — nothing passes the test | | | | | | |
| 50 | 169 | protein-tyrosine phosphatase family | Protein-tyrosine phosphatase family | protein-tyrosine phosphatase family | UniProt family | 1 | 55 (33%) | 4.9e-91 | capitalised |
| 51 | 166 | Cytoplasm | — what passes names groups it fits better (Cytoskeleton, Cell projection) | | | | | | |
| 52 | 165 | Protein transport | Endosome | same | KW-0967 | 4 | 34 (21%) | 1.5e-15 | verbatim |
| 53 | 165 | Phosphoprotein | Cytoskeleton | same | KW-0206 | 2 | 46 (28%) | 1.1e-14 | verbatim |
| 54 | 164 | Signal | — what passes names groups it fits better (extracellular region, Secreted) | | | | | | |
| 55 | 162 | Pyridoxal phosphate | Pyridoxal phosphate | same | KW-0663 | 1 | 41 (25%) | 1.8e-71 | verbatim |
| 56 | 158 | peptidase S1 family | Peptidase S1 family | peptidase S1 family | UniProt family | 1 | 116 (73%) | 2.7e-262 | capitalised |
| 57 | 156 | RNA-binding | RNA-binding | same | KW-0694 | 1 | 133 (85%) | 2.2e-167 | verbatim |
| 58 | 152 | Protein transport | Protein transport | same | KW-0653 | 1 | 48 (32%) | 3.1e-33 | verbatim |
| 59 | 151 | Leucine-rich repeat | Leucine-rich repeat | same | KW-0433 | 1 | 144 (95%) | 1.9e-263 | verbatim |
| 60 | 150 | Transmembrane helix | — what passes names groups it fits better (endoplasmic reticulum, endoplasmic reticulum membrane, Endoplasmic reticulum) | | | | | | |
| 61 | 148 | Cleavage on pair of basic residues | Cleavage on pair of basic residues | same | KW-0165 | 1 | 78 (53%) | 2.6e-104 | verbatim |
| 62 | 137 | Ribonucleoprotein | Ribonucleoprotein | same | KW-0687 | 1 | 111 (81%) | 3.9e-186 | verbatim |
| 63 | 130 | mitochondrion | Mitochondrial inner membrane | mitochondrial inner membrane | GO:0005743 | 2 | 88 (68%) | 2.3e-112 | capitalised |
| 64 | 127 | TRAFAC class myosin-kinesin ATPase superfamily | Myosin-kinesin ATPase superfamily | TRAFAC class myosin-kinesin ATPase superfamily | UniProt family | 1 | 62 (49%) | 7.0e-122 | reworded |
| 65 | 126 | Signal | Cell-matrix adhesion | cell-matrix adhesion | GO:0007160 | 3 | 31 (25%) | 1.4e-44 | capitalised |
| 66 | 125 | calcium ion binding | Calcium ion binding | calcium ion binding | GO:0005509 | 1 | 85 (68%) | 4.0e-121 | capitalised |
| 67 | 122 | Thiol protease | Thiol protease | same | KW-0788 | 1 | 29 (24%) | 3.9e-34 | verbatim |
| 68 | 122 | Nucleotide-binding | Nucleotide-binding | same | KW-0547 | 1 | 91 (75%) | 1.0e-67 | verbatim |
| 69 | 122 | chromatin | Chromatin | chromatin | GO:0000785 | 1 | 51 (42%) | 4.1e-30 | capitalised |
| 70 | 119 | Immunoglobulin domain | Immunoglobulin superfamily | immunoglobulin superfamily | UniProt family | 5 | 30 (25%) | 4.0e-38 | capitalised |
| 71 | 117 | Cell adhesion | Cell adhesion | same | KW-0130 | 1 | 109 (93%) | 4.9e-168 | verbatim |
| 72 | 114 | Secreted | Secreted | same | KW-0964 | 1 | 99 (87%) | 1.9e-78 | verbatim |
| 73 | 113 | krueppel C2H2-type zinc-finger protein family | Regulation of transcription by RNA polymerase II | regulation of transcription by RNA polymerase II | GO:0006357 | 2 | 88 (78%) | 6.5e-78 | capitalised |
| 74 | 112 | T cell receptor | T cell receptor | same | KW-1279 | 1 | 110 (98%) | 1.1e-262 | verbatim |
| 75 | 112 | GTP-binding | GTP-binding | same | KW-0342 | 1 | 68 (61%) | 1.1e-88 | verbatim |
| 76 | 111 | Kelch repeat | Kelch repeat | same | KW-0880 | 1 | 61 (55%) | 3.7e-133 | verbatim |
| 77 | 104 | type I cytokine receptor family | Type I cytokine receptor family | type I cytokine receptor family | UniProt family | 1 | 32 (31%) | 6.8e-74 | capitalised |
| 78 | 102 | Keratin | Keratin | same | KW-0416 | 1 | 101 (99%) | 7.9e-226 | verbatim |
| 79 | 100 | ANK repeat | ANK repeat | same | KW-0040 | 1 | 89 (89%) | 1.4e-159 | verbatim |
| 80 | 99 | LIM domain | LIM domain | same | KW-0440 | 1 | 52 (53%) | 1.7e-108 | verbatim |
| 81 | 99 | DNA-binding | DNA-binding | same | KW-0238 | 1 | 35 (35%) | 2.6e-10 | verbatim |
| 82 | 91 | Endoplasmic reticulum | Endoplasmic reticulum | same | KW-0256 | 1 | 57 (63%) | 1.7e-41 | verbatim |
| 83 | 90 | Secreted | Extracellular region | extracellular region | GO:0005576 | 2 | 75 (83%) | 1.6e-53 | capitalised |
| 84 | 84 | immunoglobulin complex | Immunoglobulin complex | immunoglobulin complex | GO:0019814 | 1 | 84 (100%) | 1.3e-211 | capitalised |
| 85 | 84 | nucleosome assembly protein (NAP) family | Nucleosome assembly protein family | nucleosome assembly protein (NAP) family | UniProt family | 1 | 20 (24%) | 5.7e-46 | reworded |
| 86 | 84 | Translocase | Translocase | same | KW-1278 | 1 | 73 (87%) | 1.1e-166 | verbatim |
| 87 | 83 | Defensin | Defensin | same | KW-0211 | 1 | 38 (46%) | 2.9e-88 | verbatim |
| 88 | 81 | mitochondrial carrier (TC 2.A.29) family | Mitochondrial carrier family | mitochondrial carrier (TC 2.A.29) family | UniProt family | 1 | 52 (64%) | 2.7e-130 | reworded |
| 89 | 78 | Signal | GPI-anchor | same | KW-0336 | 2 | 27 (35%) | 4.0e-37 | verbatim |
| 90 | 78 | SH3 domain | SH3 domain | same | KW-0728 | 1 | 34 (44%) | 3.2e-44 | verbatim |
| 91 | 78 | SNAP receptor activity | SNAP receptor activity | same | GO:0005484 | 1 | 33 (42%) | 1.4e-77 | verbatim |
| 92 | 77 | TRIM/RBCC family | TRIM/RBCC family | same | UniProt family | 1 | 49 (64%) | 1.5e-110 | verbatim |
| 93 | 75 | nuclear hormone receptor family | Nuclear hormone receptor family | nuclear hormone receptor family | UniProt family | 1 | 44 (59%) | 9.3e-107 | capitalised |
| 94 | 75 | peptidase C19 family | Peptidase C19 family | peptidase C19 family | UniProt family | 1 | 33 (44%) | 5.0e-61 | capitalised |
| 95 | 74 | heparin-binding growth factors family | Heparin-binding growth factors family | heparin-binding growth factors family | UniProt family | 1 | 21 (28%) | 9.6e-50 | capitalised |
| 96 | 71 | tubulin family | Tubulin family | tubulin family | UniProt family | 1 | 20 (28%) | 5.9e-45 | capitalised |
| 97 | 69 | intermediate filament family | Intermediate filament family | intermediate filament family | UniProt family | 1 | 69 (100%) | 3.9e-188 | capitalised |
| 98 | 67 | ligand-gated ion channel (TC 1.A.9) family | Ligand-gated ion channel family | ligand-gated ion channel (TC 1.A.9) family | UniProt family | 1 | 45 (67%) | 1.4e-116 | reworded |
| 99 | 67 | Metalloprotease | Metalloprotease | same | KW-0482 | 1 | 31 (46%) | 1.7e-46 | verbatim |
| 100 | 62 | olfactory receptor activity | Olfactory receptor activity | olfactory receptor activity | GO:0004984 | 1 | 62 (100%) | 1.3e-104 | capitalised |
| 101 | 60 | cytochrome P450 family | Cytochrome P450 family | cytochrome P450 family | UniProt family | 1 | 60 (100%) | 4.3e-174 | capitalised |
| 102 | 60 | actin family | Actin family | actin family | UniProt family | 1 | 20 (33%) | 2.1e-42 | capitalised |
| 103 | 59 | immunoglobulin mediated immune response | Immunoglobulin mediated immune response | immunoglobulin mediated immune response | GO:0016064 | 1 | 59 (100%) | 1.4e-151 | capitalised |
| 104 | 59 | FAD | FAD | same | KW-0274 | 1 | 43 (73%) | 1.6e-85 | verbatim |
| 105 | 57 | olfactory receptor activity | Sensory transduction | same | KW-0716 | 3 | 56 (98%) | 1.6e-82 | verbatim |
| 106 | 57 | structural constituent of chromatin | Structural constituent of chromatin | structural constituent of chromatin | GO:0030527 | 1 | 49 (86%) | 2.1e-125 | capitalised |
| 107 | 53 | Keratinization | Keratinization | same | KW-0417 | 1 | 27 (51%) | 4.4e-62 | verbatim |
| 108 | 52 | Aminoacyl-tRNA synthetase | Aminoacyl-tRNA synthetase | same | KW-0030 | 1 | 38 (73%) | 9.9e-105 | verbatim |
| 109 | 50 | Lectin | Lectin | same | KW-0430 | 1 | 45 (90%) | 6.0e-88 | verbatim |
| 110 | 48 | ubiquitin-conjugating enzyme family | Ubiquitin-conjugating enzyme family | ubiquitin-conjugating enzyme family | UniProt family | 1 | 36 (75%) | 4.9e-94 | capitalised |
| 111 | 46 | Fatty-acid binding protein (FABP) family | Fatty-acid binding protein family | Fatty-acid binding protein (FABP) family | UniProt family | 1 | 17 (37%) | 5.3e-45 | reworded |
| 112 | 45 | olfactory receptor activity | G protein-coupled receptor | same | KW-0297 | 5 | 33 (73%) | 2.1e-34 | verbatim |
| 113 | 44 | G protein-coupled receptor T2R family | G protein-coupled receptor T2R family | same | UniProt family | 1 | 28 (64%) | 9.4e-78 | verbatim |
| 114 | 43 | chemokine activity | Chemokine activity | chemokine activity | GO:0008009 | 1 | 43 (100%) | 2.5e-122 | capitalised |
| 115 | 41 | FAM90 family | FAM90 family | same | UniProt family | 1 | 23 (56%) | 9.9e-64 | verbatim |
| 116 | 41 | peptidase C14A family | Peptidase C14A family | peptidase C14A family | UniProt family | 1 | 13 (32%) | 1.1e-34 | capitalised |
| 117 | 41 | DHHC palmitoyltransferase family | DHHC palmitoyltransferase family | same | UniProt family | 1 | 20 (49%) | 8.2e-51 | verbatim |
| 118 | 40 | positive regulation of T cell mediated cytotoxicity | Positive regulation of T cell mediated cytotoxicity | positive regulation of T cell mediated cytotoxicity | GO:0001916 | 1 | 21 (52%) | 5.6e-51 | capitalised |
| 119 | 38 | serpin family | Serpin family | serpin family | UniProt family | 1 | 38 (100%) | 6.9e-117 | capitalised |
| 120 | 37 | immune response-inhibiting cell surface receptor signaling pathway | Immune response-inhibiting cell surface receptor signaling pathway | immune response-inhibiting cell surface receptor signaling pathway | GO:0002767 | 1 | 32 (86%) | 2.3e-93 | capitalised |
| 121 | 35 | GST superfamily | GST superfamily | same | UniProt family | 1 | 22 (63%) | 1.4e-61 | verbatim |
| 122 | 35 | CEA family | CEA family | same | UniProt family | 1 | 17 (49%) | 3.4e-43 | verbatim |
| 123 | 31 | mitochondrial intermembrane space | Mitochondrial intermembrane space | mitochondrial intermembrane space | GO:0005758 | 1 | 17 (55%) | 4.0e-32 | capitalised |
| 124 | 30 | transcription factor TFIID complex | Transcription factor TFIID complex | transcription factor TFIID complex | GO:0005669 | 1 | 18 (60%) | 3.4e-40 | capitalised |
| 125 | 30 | tetraspanin (TM4SF) family | Tetraspanin family | tetraspanin (TM4SF) family | UniProt family | 1 | 29 (97%) | 5.6e-88 | reworded |
| 126 | 29 | Tumor antigen | Tumor antigen | same | KW-0825 | 1 | 25 (86%) | 9.7e-67 | verbatim |
| 127 | 26 | PRAME family | PRAME family | same | UniProt family | 1 | 26 (100%) | 1.4e-83 | verbatim |
| 128 | 26 | cytidine and deoxycytidylate deaminase family | Cytidine and deoxycytidylate deaminase family | cytidine and deoxycytidylate deaminase family | UniProt family | 1 | 11 (42%) | 4.4e-28 | capitalised |
| 129 | 25 | USP17 subfamily | USP17 subfamily | same | UniProt family | 1 | 21 (84%) | 5.2e-65 | verbatim |
| 130 | 23 | Adaptive immunity | Adaptive immunity | same | KW-1064 | 1 | 23 (100%) | 2.1e-36 | verbatim |
| 131 | 22 | Voltage-gated channel | Voltage-gated channel | same | KW-0851 | 1 | 21 (95%) | 2.5e-43 | verbatim |
| 132 | 21 | glycosyltransferase 29 family | Glycosyltransferase 29 family | glycosyltransferase 29 family | UniProt family | 1 | 20 (95%) | 8.3e-65 | capitalised |
| 133 | 17 | SPATA31 family | SPATA31 family | same | UniProt family | 1 | 13 (76%) | 1.9e-39 | verbatim |
| 134 | 16 | dynein heavy chain family | Dynein heavy chain family | dynein heavy chain family | UniProt family | 1 | 15 (94%) | 1.3e-48 | capitalised |
