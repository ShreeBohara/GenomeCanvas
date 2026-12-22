// Times "Find a protein" on the whole proteome: the 95th percentile over a
// fixed list of queries, each run many times. Reads build/release/atlas-full.
//
//   corepack pnpm --filter @genomecanvas/web exec tsx --conditions=source scripts/measure-search.ts
import { readFileSync } from "node:fs";
import { createProteinSearch, loadOtherNames, loadRelease } from "@genomecanvas/query";

// Gene symbols, accessions, words and fragments of names, everyday names, and misses.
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
  "her2",
  "pd-l1",
  "TNF-α",
  "p38",
  "PSA",
  "beta-actin",
  "bradykinin",
  "HSP70",
  "integrin",
  "GABA receptor",
  "collagen IV",
  "protein kinase A",
  "LC3B",
  "TM",
  "p",
  "alpha",
  "mitogen-activated protein kinase p38 alpha",
  "xqzv",
  "nonexistent protein",
  "q9",
  "1",
];

const dir = new URL("../../../build/release/atlas-full/", import.meta.url);
const options = {
  fetch: async (input: URL | RequestInfo) =>
    new Response(readFileSync(new URL(String(input).split("/").pop() ?? "", dir))),
};
const release = await loadRelease("https://local.invalid/release/atlas-full/", options);
const otherNames = await loadOtherNames(release, options);
const t0 = performance.now();
const search = createProteinSearch(release.details.proteins, otherNames);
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
const slowest = QUERIES.map((query) => {
  const runs = Array.from({ length: RUNS }, () => {
    const start = performance.now();
    search.find(query, 8);
    return performance.now() - start;
  });
  return { query, medianMs: Number(runs.sort((a, b) => a - b)[RUNS / 2]?.toFixed(3)) };
}).sort((a, b) => b.medianMs - a.medianMs);
times.sort((a, b) => a - b);
const at = (p: number) => times[Math.min(times.length - 1, Math.floor(p * times.length))] as number;
console.log(
  JSON.stringify(
    {
      proteins: release.details.proteins.length,
      otherNames: otherNames?.names.reduce((sum, list) => sum + list.length / 2, 0) ?? 0,
      queries: QUERIES.length,
      runsEach: RUNS,
      indexBuildMs: Number(buildMs.toFixed(1)),
      medianMs: Number(at(0.5).toFixed(3)),
      p95Ms: Number(at(0.95).toFixed(3)),
      maxMs: Number(at(1).toFixed(3)),
      slowest: slowest.slice(0, 3),
    },
    null,
    2,
  ),
);
