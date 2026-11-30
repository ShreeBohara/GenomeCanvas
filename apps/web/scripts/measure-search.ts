// Times "Find a protein" on the whole proteome: the 95th percentile over a
// fixed list of queries, each run many times. Reads build/release/atlas-full.
//
//   corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source scripts/measure-search.ts
import { readFileSync } from "node:fs";
import { createProteinSearch, loadRelease } from "@genomecanvas/query";

// Gene symbols, accessions, words and fragments of names, and misses: 60 queries.
const QUERIES = [
  "TP53",
  "BRCA1",
  "BRCA2",
  "EGFR",
  "KRAS",
  "MYC",
  "INS",
  "ALB",
  "HBB",
  "CFTR",
  "TTN",
  "APOE",
  "APP",
  "SNCA",
  "HTT",
  "DMD",
  "FBN1",
  "COL1A1",
  "ACTB",
  "GAPDH",
  "P04637",
  "P38398",
  "Q8WZ42",
  "P01308",
  "P69905",
  "P02768",
  "P00533",
  "P01116",
  "O15350",
  "Q9H195",
  "kinase",
  "receptor",
  "insulin",
  "haemoglobin",
  "hemoglobin",
  "collagen",
  "zinc finger",
  "olfactory",
  "histone",
  "ubiquitin",
  "tumor",
  "channel",
  "transporter",
  "keratin",
  "mucin",
  "titin",
  "p53",
  "dehydrogenase",
  "protease",
  "immunoglobulin",
  "t",
  "tp",
  "brc",
  "ser",
  "a",
  "zz",
  "xqzv",
  "nonexistent protein",
  "q9",
  "1",
];

const dir = new URL("../../../build/release/atlas-full/", import.meta.url);
const release = await loadRelease("https://local.invalid/release/atlas-full/", {
  fetch: async (input) =>
    new Response(readFileSync(new URL(String(input).split("/").pop() ?? "", dir))),
});
const t0 = performance.now();
const search = createProteinSearch(release.details.proteins);
const buildMs = performance.now() - t0;

const RUNS = 20;
const times: number[] = [];
for (let r = 0; r < RUNS; r++) {
  for (const q of QUERIES) {
    const start = performance.now();
    search.find(q, 8);
    times.push(performance.now() - start);
  }
}
times.sort((a, b) => a - b);
const at = (p: number) => times[Math.min(times.length - 1, Math.floor(p * times.length))] as number;
console.log(
  JSON.stringify(
    {
      proteins: release.details.proteins.length,
      queries: QUERIES.length,
      runsEach: RUNS,
      indexBuildMs: Number(buildMs.toFixed(1)),
      medianMs: Number(at(0.5).toFixed(3)),
      p95Ms: Number(at(0.95).toFixed(3)),
      maxMs: Number(at(1).toFixed(3)),
    },
    null,
    2,
  ),
);
