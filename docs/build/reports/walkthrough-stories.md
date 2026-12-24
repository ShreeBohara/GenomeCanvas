STATUS: DONE
6 of 7 exit criteria passed. Not fully met: 4, because the app does not yet show the evidence for five steps of the recommended stories in the panel or on the map.

<!-- stories -->
# Three stories for the first walkthroughs

**For the owner: this first part is all you need to choose.** Five stories follow, the best first. Say "take your three", or name others. Every story opens on a real part of the map.

### 1. Is part of you a virus? (recommended: the family story)

![Sixteen virus proteins stand together with nothing else near](../visuals/walkthrough-stories/syncytin-1-desktop.webp)

Partly, yes: a gene that came from a virus makes a protein that helps to build the placenta. On the map it stands in a clump of 16 such proteins with nothing else near, though by UniProt's account only two of them still do that work.

### 2. Which proteins does p53 resemble? (recommended: the surprise)

![p53 at the left, and six of its ten closest far off at the right](../visuals/walkthrough-stories/p53-2-desktop.webp)

Not only its own two sisters: six of the ten closest belong to another family, called grainyhead and CP2, which stands far across the map. Crystal structures published in 2018 found that the DNA-binding parts of the two families do share a basic fold.

### 3. How many of our proteins have no known job? (recommended: the limits)

![A grey part of the map where few proteins have a known role](../visuals/walkthrough-stories/unwritten-1-desktop.webp)

UniProt has written no function text for 3,068 of the 20,429 proteins here, about 15%, and many of them gather in one grey part of the map. But "nothing written" is not "nothing known": some are well understood, and some may not be proteins at all.

### 4. What does milk have to do with killing germs? (first reserve)

![The milk protein in the middle of the lysozymes](../visuals/walkthrough-stories/milk-1-desktop.webp)

A protein that helps to make milk sugar stands among the lysozymes, enzymes that break open bacteria. Its gene began as a copy of a lysozyme gene, and it has since lost the enzyme's work and taken up another.

### 5. How can one gene make several hormones? (second reserve)

![The hormone precursor at the left; its receptors are at the right, unnamed](../visuals/walkthrough-stories/glucagon-3-desktop.webp)

One gene makes one long chain, and the body cuts glucagon, GLP-1 and GLP-2 out of it. The hormones and the receptors that read them work together, yet stand far apart, because the map shows likeness and not partnership.

### My three, and why

**Take 1, 2 and 3.** Together they are the family, the surprise and the limits that the order asked for, and each fails without the map.

- **The virus story** has the clearest picture of all: one clump, one question, and an answer most people have never heard. It also teaches the main lesson at once, because the protein most like syncytin-1 has lost its power to fuse cells.
- **The p53 story** is the one for biologists. The likeness was predicted in 2008 and seen in crystals in 2018, so the map did not discover it. But the list shows it from sequence alone, and a reader can check it.
- **The no-text story** says plainly what is not known, which few atlases do.
- **Milk** is as sound as the first three and the easiest to tell, but it teaches the virus story's lesson a second time. If the virus story feels wrong for the front page, take milk in its place.
- **The hormones** come last. The map cannot yet name two proteins that are not alike, so the picture is weak. These proteins are also in the news because medicines act on them, and a careless word would read as medical advice.

The p53 story should replace today's "Follow p53 and titin": two walkthroughs about p53 would be one too many.

# The stories, step by step

The block after each address is what a reader sees. It is **GenomeCanvas wording**, and the page must say so. Text in curly quotes with a UniProt number is UniProt's own, word for word. "Closest" always means the ten closest by a numeric summary of the whole sequence (UniProt's ProtT5 embeddings). That is a **prediction about sequences**, never evidence of a shared job.

Kinds used below: *measured*, *curated*, *predicted*. Nothing here is *generated*. Table names are those of the full edition (`build/tables/full/`).

## Story 1. Is part of you a virus?

**Step 1. A human gene that came from a virus**
`/?focus=Q9UQF0&region=-40.770,-37.500,30.000,24.000,ba890357`

> Syncytin-1 is a human protein whose gene came from a virus that entered our ancestors' DNA. While a placenta forms, it helps cells melt together into one sheet. UniProt says it “has retained its original fusogenic properties and participates in trophoblast fusion and the formation of a syncytium during placenta morphogenesis” (UniProt, Q9UQF0).

- The gene came from a virus and is active in the placenta. *Measured*: [Mi and others, 2000](https://doi.org/10.1038/35001608); [Blond and others, 2000](https://doi.org/10.1128/jvi.74.7.3321-3329.2000).
- What it does. *Curated*: `comments`, function, Q9UQF0.

**Step 2. It does not stand alone**
`/?focus=Q9UQF0&region=-40.770,-37.500,2.000,2.000,ba890357`

> Sixteen proteins stand here, and nothing else is near. Each is an envelope protein, the outer coat of a virus, made by a gene that is now part of human DNA. All ten proteins closest to syncytin-1 are in this clump. The comparison read only their sequences.

- 16 stand together, and all are envelope proteins. *Predicted* place (`map_positions`: 14 lie within 0.1 of syncytin-1, the 15th at 0.6, the next protein of any other kind at 4.8). *Curated* family (`comments`, similarity).
- All ten closest are in the clump. *Predicted*: `closest_proteins`, Q9UQF0.

**Step 3. A second one that builds the placenta**
`/?focus=P60508&region=-40.770,-37.500,2.000,2.000,ba890357`

> Syncytin-2 comes from a different old virus, and UniProt describes its work in the same words. In 2003 researchers searched human DNA for envelope genes and tested each one they found in living cells. Two made cells fuse: syncytin-1 and syncytin-2.

- The same words: “has retained its original fusogenic properties and participates in trophoblast fusion” (UniProt, P60508). *Curated*.
- The search and the two that fused. *Measured*: [Blaise and others, 2003](https://doi.org/10.1073/pnas.2132646100). They tested 16 genes. That is **not** the same 16 as on the map, so the step leaves the number out.

**Step 4. The most alike, but not in what it does**
`/?focus=P60507&region=-40.770,-37.500,2.000,2.000,ba890357`

> Of all proteins, ERVFC1 is the closest to syncytin-1, at 0.97 out of 1. Yet UniProt says: “This endogenous envelope protein has lost its original fusogenic properties.” (UniProt, P60507) The same is recorded for 9 of the 16. A very similar sequence is not the same ability.

- Closest, at 0.97. *Predicted*: `closest_proteins`, Q9UQF0, rank 1.
- It lost the ability. *Curated* from an experiment: `comments`, function, P60507; UniProt cites Blaise 2003.
- 9 lost it, 2 kept it, and for 5 UniProt says neither. *Curated*: `comments`, function, counted.

**Step 5. What the map cannot tell**
`/?focus=B6SEH8&region=-40.770,-37.500,2.000,2.000,ba890357`

> ERVV-1 stands in the same clump, and UniProt has no function text for it. The map cannot say whether it fuses cells; an experiment published in 2013 found that it does not. Nor does the map show that these genes came from viruses. That is known from other work. Nine more proteins of this kind have no place on the map at all.

- No function text. *Curated*, by its absence: `comments`, B6SEH8.
- It does not fuse cells. *Measured*: [Esnault and others, 2013](https://doi.org/10.1371/journal.pgen.1003400), which calls the gene envV1.
- 25 in the atlas, 16 placed, 9 not. *Curated* family, and the reason in `embedding_coverage`: they are outside the one-protein-per-gene set that UniProt computed embeddings for.

**Trying to prove it wrong.**
- *Is the clump only a trick of the flat map?* No. All ten closest, computed without the map, are envelope proteins too.
- *Do all of them build the placenta?* No, and step 4 says so.
- *Are there only two that fuse?* A third human envelope gene, envP(b), was later reported to fuse cells, though placental cells did not need it ([Vargas and others, 2012](https://doi.org/10.1016/j.virol.2011.12.015)). I found no protein under that name in this edition. It is not ERVPABLB-1, whose older name is envR(b). Step 3 therefore says what the 2003 study found, and not "only two".
- *Does the region's name fit?* No. The group is called "DNA-binding": 35 of its 99 proteins carry that keyword, and none of the envelope proteins does. The steps stay close in, where that name is not drawn.

**The map cannot tell** which of these proteins still fuse cells, that they came from viruses, or when.

**A biologist must confirm (ten minutes):**
1. "Melt together into one sheet" is fair for trophoblast fusion and the syncytium.
2. "The outer coat of a virus" is fair for an envelope protein.
3. "Comes from a different old virus" is fair for HERV-W and HERV-FRD.
4. Step 3 is still right given envP(b).

**It needs from the app:**
- UniProt's whole function text, or a chosen sentence of it. The panel shows only the first sentence, and for ERVFC1 the first sentence leaves out the loss. **Step 4 depends on this.**
- A way to mark a set of proteins, here the 2 that kept the ability and the 9 that lost it.

## Story 2. Which proteins does p53 resemble?

**Step 1. p53 and the dot beside it**
`/?focus=P04637&region=-48.600,48.000,5.000,5.000,ba890357`

> This is p53, a “Multifunctional transcription factor that induces cell cycle arrest, DNA repair or apoptosis upon binding to its target DNA sequence” (UniProt, P04637). The nearest dot is RELA, which also controls genes. But a flat map cannot keep every likeness. The full comparison gives a different answer.

- What p53 does, and that RELA is a transcription factor: “NF-kappa-B is a pleiotropic transcription factor present in almost all cell types” (UniProt, Q04206). *Curated*.
- RELA is the nearest dot. *Predicted*: `map_positions`.

**Step 2. The ten closest are in two places**
`/?focus=P04637&region=-30.400,49.000,46.000,16.000,ba890357`

> These are the ten proteins whose whole sequences are most like p53's. Two are its known sisters, TP73 and TP63. Six belong to another family, grainyhead and CP2, and stand far across the map. One of them, GRHL3, scores as high as TP73: 0.87 for both.

- The ten, and 0.87. *Predicted*: `closest_proteins`, P04637.
- Which family each belongs to. *Curated*: `comments`, similarity ("grh/CP2 family", "p53 family"). The atlas holds 6 grainyhead and CP2 proteins, and all 6 are on the list.

**Step 3. The other side agrees**
`/?focus=Q8TE85&region=-12.100,50.200,5.000,5.000,ba890357`

> Start from GRHL3 instead, and all three members of the p53 family are among its ten closest. UniProt describes its work in other terms: “Transcription factor playing important roles in primary neurulation and in the differentiation of stratified epithelia” (UniProt, Q8TE85). Those are the first shaping of the brain and spinal cord, and the making of layered tissue such as skin.

- TP73, TP53 and TP63 are on its list. *Predicted*: `closest_proteins`, Q8TE85.
- What GRHL3 does. *Curated*, carried over from a related protein ("By similarity"): `comments`, function, Q8TE85.

**Step 4. Is the likeness real?**
`/?focus=Q9NZI5&region=-30.400,49.000,46.000,16.000,ba890357`

> In 2008 researchers predicted that this family folds like p53. In 2018 others saw it in crystals: the part of GRHL1 that grips DNA has the same basic fold as p53's, although only 10% of the building blocks match. The two still prefer different stretches of DNA.

- The prediction, which names the same six proteins. *Predicted*: [Kokoszynska and others, 2008](https://doi.org/10.4161/cc.7.18.6680).
- The crystals: p53 was the closest known structure to GRHL1, with 10% of the sequence the same and the backbones 2.2 ångströms apart. *Measured*: [Ming and others, 2018](https://doi.org/10.1093/nar/gkx1299).

**Step 5. What the list cannot tell**
`/?focus=O94916&region=-45.000,40.000,20.000,22.000,ba890357`

> A list of ten can miss. NFAT5 has the same kind of DNA-binding domain as NFATC2, which is on p53's list. Yet neither NFATC2 nor p53 is among NFAT5's ten closest. So a missing name does not mean "unrelated", and a name on the list does not mean "same job".

- NFAT5, NFATC2 and RELA each have a domain that UniProt calls RHD. *Predicted* by a sequence rule: `features`, domain.
- Neither is on NFAT5's list. *Predicted*: `closest_proteins`, O94916.

**Trying to prove it wrong.**
- *Could six grainyhead and CP2 proteins be there by luck?* They are every one the atlas has. All six have TP73 on their own lists, though only two, GRHL2 and GRHL3, have p53 itself. Step 3 therefore uses GRHL3 and does not say "all of them".
- *Does the map agree?* No. TP73 is only p53's 125th nearest dot and GRHL3 its 2,654th. Only 2 of the ten, RELA and NFATC2, are among its 10 nearest dots. The story has to say this, and steps 1 and 2 do.
- *Is it news?* No. It has been in print since 2008, and step 4 says so.
- *Do only these two families share the fold?* No. The 2018 paper says that six other families of transcription factors have the same kind of core. Step 4 therefore says "the same basic fold", not "a fold of their own".
- *Is their work unrelated?* Do not say that. The 2018 paper describes p53 and grainyhead proteins working together in skin.

**The map cannot tell** whether two proteins share an ancestor, a fold or a job. Only step 4's papers carry the claim about the fold.

**A biologist must confirm (ten minutes):**
1. "The same basic fold" is fair for an immunoglobulin-like core.
2. "Prefer different stretches of DNA" is fair. The paper finds the way they bind similar, and the preferred sequences related but not the same.
3. "Sisters" is fair for TP63 and TP73.
4. The plain words for neurulation and stratified epithelia.
5. NFAT5's RHD is the same kind of domain as NFATC2's.

**It needs from the app:**
- The family line from UniProt. Without it a reader must take "grainyhead and CP2" on trust.
- A paper as the source of a step, with its link.
- Names on the map for proteins outside the ten. In step 5 NFATC2 is in view but has no name.

## Story 3. How many of our proteins have no known job?

**Step 1. The grey part of the map**
`/?region=-69.000,-35.000,24.000,20.000,ba890357`

> UniProt has no function text for 3,068 of the 20,429 proteins here, about 15%. They are not spread evenly. In this one group of 528, 432 have none. Nothing they share was clear enough to give the group a name.

- 3,068 of 20,429. *Curated*, counted: `proteins` and `comments`, function.
- 432 of 528, the most in any group. *Predicted* grouping (`map_positions`, `groups` 2), *curated* text. By share the PRAME family is higher, but it is small.

**Step 2. Some may not be proteins at all**
`/?focus=Q8NBB2&region=-69.000,-35.000,24.000,20.000,ba890357`

> UniProt is not sure that ST20-AS1 exists as a protein. It warns: “Product of a dubious CDS prediction. May be a non-coding RNA. No experimental confirmation available.” (UniProt, Q8NBB2) UniProt gives 240 human proteins here a warning like that, and 199 of them are in this group.

- The warning. *Curated*: `comments`, caution. Existence is "uncertain" for 240 of the 528: `proteins`, protein_existence.

**Step 3. A name can be out of date**
`/?focus=Q6ZUJ4&region=-69.000,-35.000,24.000,20.000,ba890357`

> This one is still named "Uncharacterized protein C3orf62". Yet UniProt says what it is for: “Essential for normal spermatogenesis and male fertility.” (UniProt, Q6ZUJ4) UniProt carried that over from the mouse protein. Its place among unknowns would not have told you.

- The name and the text. *Curated*, by similarity to the mouse protein: `proteins`, `comments`.
- Only 2 of its ten closest have a function text. *Predicted* list, *curated* text.

**Step 4. Nothing written is not nothing known**
`/?focus=P04746&region=35.680,-31.670,3.000,3.000,ba890357`

> Pancreatic amylase digests starch. UniProt records the reaction, but its function text is empty. Its near twin in saliva has one: “Calcium-binding enzyme that initiates starch digestion in the oral cavity” (UniProt, P0DUB6). For 66 proteins the reaction is known and the function text is missing.

- No function text, but a reaction. *Curated*: `comments`, catalytic activity, P04746.
- "Near twin": AMY1A is among its four closest, all shown as 1.00. *Predicted*: `closest_proteins`.

**Step 5. The neighbours cannot fill the gap**
`/?focus=P09105&region=70.330,-7.550,3.000,3.000,ba890357`

> All ten proteins closest to HBQ1 are globins, the family that includes the oxygen carriers of blood. It would be easy to write "carries oxygen" here. But a study in 1989 called its role in the body unknown, and UniProt still has no function text for it. A neighbour is a good question, not an answer.

- All ten are globins, and 9 of them have a function text. *Predicted* list, *curated* family and text.
- Role unknown. *Measured*, as the reason for the study: [Leung and others, 1989](https://doi.org/10.1093/nar/17.20.8283). [Clegg, 1987](https://doi.org/10.1038/329465a0) asked whether it is a real globin at all.

**Trying to prove it wrong.**
- *Does "no text" mean "unknown"?* No, and steps 3 and 4 show both ways it fails. The opening question is what people ask; the answer must not say "3,068 proteins of unknown function". In addition, 13 function texts begin with "Unknown" or "Not known", so the count is also too low.
- *Is the grey part one real family?* Probably not. Its proteins are short (median 136 units, against 415 for the atlas), and many are doubtful. They may stand together for that reason alone. This is my reading, not a result.
- *Has HBQ1 been studied since?* I found one recent paper about it in brain tumours, and none that settles its normal role. UniProt also gives it the keyword "Oxygen transport", which sits badly with an empty function text. The app colours it "Channel or transporter" because of its keyword "Transport".
- *Do neighbours never help?* Sometimes they do: for 344 of the 3,047 placed proteins without text, all ten closest have one. For 288, none does.

**The map cannot tell** what any of these proteins does, or whether one exists.

**A biologist must confirm (ten minutes):**
1. HBQ1's role is still open, and "carries oxygen" would be wrong or unproven. **This is the claim I am least sure of.**
2. "The family that includes the oxygen carriers of blood" is fair. Two of the ten, NGB and CYGB, are not among those carriers.
3. "Near twin" is fair for the two amylases.
4. "Not sure that it exists as a protein" is fair for UniProt's "uncertain".

**It needs from the app:**
- UniProt's caution and its judgement on existence. **Step 2 depends on this.**
- The reaction an enzyme drives (catalytic activity). **Step 4 depends on this.**
- A way to show which proteins have no function text. The grey of "Not classified" is close to that, but it means "no role from the keywords".

## Story 4 (reserve). What does milk have to do with killing germs?

**Step 1. The milk protein.** `/?focus=P00709&region=22.470,-60.950,3.000,3.000,ba890357`

> Alpha-lactalbumin is a “Regulatory subunit of lactose synthase” (UniProt, P00709): it helps to make milk sugar. Yet six of its ten closest proteins are lysozymes or lysozyme-like proteins.

- *Curated* text; *predicted* list; *curated* family (glycosyl hydrolase 22, 8 members).

**Step 2. The germ killer.** `/?focus=P61626&region=22.470,-60.950,3.000,3.000,ba890357`

> “Lysozymes have primarily a bacteriolytic function” (UniProt, P61626): they break open bacteria. The milk protein's gene began as a copy of a lysozyme gene, 300 to 400 million years ago. About 40% of the sequence is still the same.

- *Curated* text. The copy, its date and the 40%: a review, [Qasba and Kumar, 1997](https://doi.org/10.3109/10409239709082574). My own alignment of the two domains gives 39%.

**Step 3. The tool is gone.** `/?focus=Q96KX0&region=22.470,-60.950,3.000,3.000,ba890357`

> The milk protein has lost the parts of lysozyme that do the cutting. It is not the only one. LYZL4 “Has no detectable bacteriolytic and lysozyme activities in vitro” (UniProt, Q96KX0). A family can keep its shape and change its work.

- LYZ has active sites at 53 and 71; LALBA has none marked, and other building blocks stand there. *Curated*: `features`; my alignment.

**Step 4. Milk is not a family.** `/?focus=P05814&region=-18.700,-39.600,92.000,50.000,ba890357`

> Beta-casein is also a milk protein. None of the three caseins is among alpha-lactalbumin's ten closest. Proteins that end up in the same place need not be alike.

- *Predicted* list.

**Step 5. The one that got away.** `/?focus=Q8IXA5&region=-1.500,-38.000,56.000,52.000,ba890357`

> SPACA3 belongs to the same family, and 52% of its lysozyme part matches lysozyme. Yet no member of the family is on its list. The summary covers the whole protein, and SPACA3 carries extra parts. The list can miss a true relative.

- *Curated* family; my alignment; *predicted* list. "Because of the extra parts" is my reading: UniProt marks a membrane anchor at 64 to 84.

**Trying to prove it wrong.** SPACA3 is the family member that does not fit, and it became step 5. The last four names on the milk protein's list are not in the family: a list of ten always has ten names.

**The map cannot tell** that one gene was copied from the other, or that the work changed.

**A biologist must confirm:** the date and the word "copy"; "the parts that do the cutting"; "break open bacteria".

**It needs from the app:** the family line, a paper as a source, and active sites in the panel.

## Story 5 (reserve). How can one gene make several hormones?

**Step 1. One chain, several hormones.** `/?focus=P01275&region=-47.100,-54.700,5.000,5.000,ba890357`

> This gene makes a chain of 180 units. The body cuts it into pieces, among them glucagon, GLP-1 and GLP-2. Glucagon “raises plasma glucose levels in response to insulin-induced hypoglycemia” (UniProt, P01275), while GLP-1 is a “Potent stimulator of glucose-dependent insulin release” (UniProt, P01275).

- The pieces are at 53–81, 92–128 and 146–178. *Curated*: `features`, peptide, P01275. That the gut makes the shorter, active GLP-1: *measured*, [Ørskov and others, 1989](https://doi.org/10.1016/s0021-9258(18)51561-1).

**Step 2. The receptor for one of them.** `/?focus=P43220&region=44.400,-34.000,4.000,4.000,ba890357`

> GLP1R is the receptor that reads GLP-1. Its ten closest are all receptors of one family, and the receptor for glucagon is among them.

- *Predicted* list; *curated* family (G protein-coupled receptor 2).

**Step 3. The list can miss.** `/?focus=O95838&region=44.400,-34.000,4.000,4.000,ba890357`

> GLP2R reads GLP-2. It stands beside GLP1R, and GLP1R is on its list, but it is not on GLP1R's list. Ten places were not enough.

- *Predicted* list and place (0.6 apart).

**Step 4. What the map cannot tell.** `/?focus=P01275&region=-1.400,-44.500,104.000,40.000,ba890357`

> The hormones and their receptors work together, yet neither is on the other's list. The map shows which sequences are alike. It does not show which proteins meet.

- *Predicted* lists, P01275 and P43220.

**Trying to prove it wrong.** Only two of the precursor's ten closest, VIP and ADCYAP1, are in its own family. The other eight are precursors of unrelated hormones, so "closest" here may mean little more than "a short chain that gets cut". The story must not call them relatives.

**The map cannot tell** which hormone fits which receptor, or what any medicine does. The story must say nothing about medicines.

**A biologist must confirm:** "raises" and "stimulates" for the two hormones in plain words; that GLP-1's active form is shorter than the 92–128 that UniProt lists.

**It needs from the app:** two proteins named at once that are not alike (in step 4 the receptor has no name), and the cut pieces drawn along the chain.

# Candidates that failed

I tested 14. Five are above.

| Candidate | What the data shows | Why not |
|---|---|---|
| Haemoglobin (HBB) | All ten closest are globins; their group is named "Metalloprotease" | The lesson is about our region names, not about biology. Its best part, HBQ1, went into story 3 |
| Smell receptors | 432, in four groups of 280, 62, 57 and 33 | A count, with no question behind it. The map adds only "there are many" |
| Keratins | 54, all in one group | They stand together, and that is all |
| ACE2 | Closest are ACE, NLN and ANPEP, all protein-cutting enzymes | People know it as the door for the COVID-19 virus, which the release does not show; close to medical advice |
| Angiotensinogen (AGT) | All ten closest are serpins, which mostly block enzymes; it is a hormone precursor | Sound, but it is the milk story's lesson with a blood-pressure subject |
| Eye-lens crystallins | Alpha and gamma crystallin stand 116 apart | The famous part, lens proteins borrowed from enzymes, is about other animals |
| Haptoglobin (HP) | Closest are HPR and CFHR4, then protein-cutting enzymes | Close to the milk story, and harder to explain |
| Insulin (INS) | Closest are INSL3, RLN3 and INSL5, then unrelated hormones; IGF1 is missing | Its best known relative is absent, so the story would be an apology; medical |
| Colour vision (OPN1LW) | Closest are three green opsins, then OPN1SW and RHO | Correct and expected. Nobody would be surprised |

<!-- stories -->

# What the app needs, in one list

In order of how much depends on it. The first three each block a step of my three stories.

1. **More of UniProt's text in the panel or the step:** a chosen sentence of the function text, not only the first (story 1, step 4). The release already holds the whole text, in the per-protein records.
2. **Caution and existence** (story 3, step 2). In the tables, not in the release.
3. **Catalytic activity** (story 3, step 4; also useful for every enzyme). In the tables, not in the release.
4. **The family line** (stories 1, 2, 4 and 5). In the tables, not in the release.
5. **A paper as a step's source**, with authors, year and link (all five).
6. **Names for proteins a step chooses,** not only for the ten closest (stories 2 and 5), and marks for a set (stories 1 and 3).
7. **On a phone, the step's words must carry the evidence.** The panel starts folded to the name and role, so the sentence and the list are a tap away.
8. **A test that fails when a story's numbers change** with a new edition. `check_stories.py` is a start.

Until 1 to 4 exist, a step can still quote the text itself, with UniProt named as its source.

# Evidence for the seven criteria

The script is [`check_stories.py`](../visuals/walkthrough-stories/check_stories.py). Its output is [`check_stories.txt`](../visuals/walkthrough-stories/check_stories.txt). Run it inside `forge/`, with the full edition built:

`uv run --frozen python ../docs/build/visuals/walkthrough-stories/check_stories.py`

1. **The first page lets the owner choose: met.** Five stories, each with its question, a two-sentence answer and a picture, then my three and why.

2. **Every number is printed by the script: met.** It recomputes each number from the full edition's tables and compares it with the value I wrote by hand. It then checks the report: 57 numbers in the stories and the failed candidates are among those printed, or among the six listed at the top of the script as a paper's. Its limit: it checks that a number was printed, not that it stands in the right sentence. Numbers in this evidence section are outside it. Last lines:

   ```
   ok   14 UniProt sentences stand word for word in their record
   ok   24 accessions exist in the release
   ok   24 addresses name proteins, roles and parts of this release
   ok   57 numbers in the stories come from above or from a named paper

   All checks passed.
   ```

   Seen to fail twice. In a copy of the tables I changed p53's similarity to GRHL3 from 0.8665 to 0.8565 and passed it with `--tables`:

   ```
   FAIL similarity TP53 to GRHL3: 0.8565  (written: 0.8665)
   FAIL the same two, as the app prints them: ['0.86', '0.87']  (written: ['0.87', '0.87'])
   2 checks FAILED.
   ```

   In the report I changed 3,068 to 3,086, and the number check failed on `3086`. Both were put back.

3. **Kind, source, accessions, DOIs: met.** All 11 DOIs resolve at doi.org (`--dois`). These publishers answered the script with 403: PNAS, Oxford University Press (two papers), the American Society for Microbiology, and Taylor & Francis (two papers). Nature, Elsevier's link page and PLOS answered 200.

4. **Each address opened and shows what its step says: not fully met.** All 15 addresses of the three stories were opened in the full edition at 1440×900 and 375×812, and each showed the right protein, place and list. The pictures are in [`docs/build/visuals/walkthrough-stories/`](../visuals/walkthrough-stories/), named by story, step and size. What the app does not show today:
   - Story 1, step 4: the sentence that ERVFC1 lost the ability.
   - Story 2, step 5: the name of NFATC2 on the map, and the shared domain.
   - Story 3, step 1: the counts 3,068 and 432. Step 2: UniProt's caution. Step 4: the reaction.
   - On a phone, the function sentence and the list need one tap to open the panel (pictures ending in `phone-open`), and the lower rows of the list need a scroll.

   All of these are in the list of what the app needs. Until then the step's own words must carry them.

5. **What the map cannot tell, and what a biologist must confirm: met.** Under each story.

6. **Failed candidates with reasons: met.** Nine, in the table above.

7. **`corepack pnpm check` exits 0, clean tree, small commits: met.** Last line: "First-load JavaScript: 142.6 KB gzip, within the 150.0 KB budget.", then exit code 0.

## Papers: what I read

- **The passage itself:** Ming 2018 and Esnault 2013, both in Europe PMC's full text.
- **The abstract only,** at Europe PMC: Mi 2000, Blond 2000, Blaise 2003, Kokoszynska 2008, Leung 1989, Clegg 1987, Vargas 2012, Qasba 1997, Ørskov 1989. Each claim above rests on something its abstract says. I did not open the full papers.
- No web searches were used, only Europe PMC's own search. No sentence of a paper is quoted.

## Decisions and departures

- **One number was wrong, and the lead found it.** Story 3, step 2 said that UniProt warns about 242 proteins; the right number is 240. The script had counted every caution with the word "dubious" in it. In two of them the word is about something else: for CASZ1 (Q86V15) another protein from the same gene, and for DNAJB11 (Q9UBS4) two reported interactions, because the experiment probably put the protein in the wrong place in the cell. The script now looks for "product of a dubious prediction" (UniProt once writes "production"). The 199 in the group stands. This 240 is not the 240 of the group whose existence is uncertain: the two sets share 198 proteins but are not the same, so the number check alone could not tell them apart. With 242 written back into the report, the number check failed on `242`; with 242 in the script, it failed with "240 (written: 242)". Both were put right.
- **I read the other counts that rest on words in free text, and none changes.** "Fusogenic": the script looks only at the 16 placed envelope proteins and only for "has lost its (original) fusogenic" or "retained its original fusogenic", and all 11 texts say it of the protein itself. "Unknown" and "Not known": all 13 texts say it of the protein itself, but each then adds something, such as "Binds calcium" for RCN2. So 13 counts how texts begin, not proteins of which nothing is known. It also misses texts that say the same further in, such as those of ALLC and LGALS2. The family counts match UniProt's line "Belongs to the … family", with no false hit.
- **The lead's numbers hold** wherever I checked them: p53's ten, 3,068, and 432 of 528. One thing to add: the p53 likeness has been in print since 2008.
- **Two of my own sentences were wrong, and checking caught them.** I had written that p53 and GRHL1 hold DNA in different ways; the paper says similar ways, with different preferred sequences. I had also taken envP(b) and ERVPABLB-1 for the same gene, which would have set UniProt against the papers for no reason.
- **The full edition was served on port 5187 by the repository's own commands,** not through the preview tool, whose settings know only port 5173. The server is stopped. No browser suite was run: a throwaway Playwright script, not committed, opened the addresses and took the pictures.
- **The addresses will break with a new map.** Each carries the mark of this layout (`ba890357`), and the app refuses a region from another one.
- **Only the light theme was photographed.** The order asks about sizes, not themes.
