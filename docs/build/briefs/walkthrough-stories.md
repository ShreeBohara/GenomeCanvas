# Work order: three stories for the first walkthroughs

**Before round three; research only.** The first public version opens with three sourced walkthroughs (`PROJECT.md`, section 4). This step finds the stories and proves that the release can carry them. It builds nothing and changes no code, so it can run beside the protein page. The owner decides afterwards whether and when round three starts.

## Goal

The owner reads one page and can choose three stories, or accept the three you recommend. Whoever builds them needs no more research: every step, claim and source is written down, and every claim has been checked against the data.

## What makes a story good

- **A question someone would ask anyway,** without knowing what a map of proteins is. The first sentence makes a stranger want the second.
- **The map does work.** The answer depends on seeing where proteins sit, which are closest, or how they are spread. A story that reads as well as plain text is not a walkthrough.
- **Every claim rests on something shown:** a value in the release, UniProt's own sentence quoted exactly, or a published paper, named and linked. A claim that needs a paper says so and does not pretend that the map proves it.
- **It says what the map cannot tell,** in at least one step.
- **Three to six steps,** each one short paragraph.

The three together show different things: one about a family, one that surprises someone who knows biology, and one about the limits of what is known.

## Read first

1. `AGENTS.md`, especially data honesty and the product rules.
2. `PROJECT.md`, sections 1 to 4.
3. In `Documents/genomecanvas-2.0-plan.md`: sections 4.5 and 4.10, and Phase 5.
4. `docs/build/briefs/walkthrough-biology.md`, an older order for a single walkthrough. This step replaces its choice of a question; its rules for evidence stand.
5. `docs/formats/closest-1.md`, `docs/formats/curated-records-1.md`, `docs/data/dictionary.md` and `docs/build/reports/map-screen.md`.
6. Today's walkthrough: `apps/web/src/trail.ts` and `trail-reader.tsx`, and the running app.

## Candidates to test first

The lead looked at the full edition's tables on 23 December 2026. These are leads, not results: check each number yourself, and add candidates of your own.

- **p53's unexpected relatives.** Its ten closest by the summary of the whole sequence are GRHL3, TP73, GRHL2, UBP1, GRHL1, TFCP2, TFCP2L1, NFATC2, TP63 and RELA. Six of them are grainyhead or CP2 proteins. Has a published structure shown that their DNA-binding parts fold alike? If so, the summaries found a relationship that is hard to see in the sequences.
- **One precursor, several hormones, and the receptors that read them.** GCG is cut into glucagon and GLP-1, among others. GLP1R's closest include the receptors for glucagon and GIP. These proteins are in the news because medicines act on them; say nothing about treatment.
- **What has no function written down yet.** 3,068 proteins have no function text in the release, and in one unnamed group 432 of 528 are among them. Where do they gather, and what may their neighbours suggest, or not suggest? "No text at UniProt" is not the same as "unknown".
- **The proteins that carry oxygen.** The ten closest to HBB are all globins, myoglobin and cytoglobin included. Yet the region they stand in is named after metalloproteases: a good lesson in what a region's name means.
- Smell receptors, keratins and ACE2 are possible too.

## What to do

1. **Test at least eight candidates** against the tables. For each, note what the data shows, where the proteins sit, whether the story survives, and why or why not.
2. **Write out the best five,** step by step. For each step: what the map shows and the address that shows it (the map's address carries the protein, the roles and the part of the map); the words a reader sees; and each claim with its kind (measured, curated, predicted or generated) and its source: the table and row, UniProt's sentence with its accession, or the paper with its DOI.
3. **Check every claim twice:** once against the data, by a script that you commit, and once by trying to prove it wrong. Look for the counterexample, the older name, the family member that does not fit.
4. **Read what you cite,** at least the abstract and the passage that carries the claim. Say which papers you could not open.
5. **Recommend three,** with reasons, and list what a biologist must confirm for each, so that a story takes them ten minutes.
6. **List what each story needs from the app** that is not there yet.

## Decisions already taken

- **The release is the evidence.** If a story needs data that the release lacks, name the gap and choose another story, or show the paper instead. Add no data source.
- **Similarity is a prediction about sequences.** Being close on the map or in the list of the ten closest does not show that two proteins do the same job. No sentence may suggest it does.
- **The narration is GenomeCanvas wording and says so.** UniProt's text is quoted exactly.
- **No medical advice,** and nothing that reads like it.

## Constraints

- Papers come from the publisher, PubMed, Europe PMC or a preprint server. Quote at most one short sentence of a paper, under fifteen words; otherwise say it in your own words and link it.
- At most 60 web searches.
- Your files: this order, `docs/build/reports/walkthrough-stories.md`, and `docs/build/visuals/walkthrough-stories/` for one script, its output and the pictures (under 4 MB together). Change nothing else.
- Ports and data as your starting prompt says. Never write into the main checkout.

## Done when

Give the command and the last lines of its output where there is one.

1. The report's first page lets the owner choose: five stories, each with its opening question, its answer in two sentences and one picture of the map; then your three, and why.
2. Every number in the report is printed by the committed script from the full edition's tables. Change one number in the script's input and show that the check fails.
3. Every claim has its kind and its source, every accession exists in the release, and every DOI resolves. Name the publishers that refuse a script.
4. Each address in the three recommended stories has been opened in the full edition and shows what its step says, at 1440×900 and 375×812.
5. For each story: what the map cannot tell, and what a biologist must confirm.
6. The candidates that failed are listed with the reason.
7. `corepack pnpm check` exits 0, the tree is clean, and the commits are small.

## How to work

Decide and document; do not stop to ask. Where the data disagrees with this order, the data wins: say what you found. If the step runs long, cut the fifth story, then the fourth. Never cut the second check of a claim.

## Report

`docs/build/reports/walkthrough-stories.md`, committed, with the same text as your reply. The first line is `STATUS: DONE`, `STATUS: PARTIAL` or `STATUS: BLOCKED`, and the second says how many exit criteria passed.
