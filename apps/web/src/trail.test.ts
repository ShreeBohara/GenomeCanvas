import { loadRelease, type ReleaseDetails } from "@genomecanvas/query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fakeFetch, fakeRelease } from "../../../packages/query/src/test-utils.js";
import { offlineWalkthrough } from "./offline-walkthrough.js";
import { parseAtlasSearch, readSearch, writeSearch } from "./atlas-search.js";
import {
  editionFolder,
  reviewedProfile,
  type StepId,
  resolveTrail,
  trailAddress,
  trailSearch,
} from "./trail.js";
import { TrailFacts } from "./trail-reader.js";

const pins = {
  "atlas-sample": "b52f02eab45187de26627f9f6903c92f405dad59da478a2cae387bc888a8e0ac",
  "atlas-full": "0db0aa8867bda9d30f7e803de4d74df51a9b8246fa2a8431ebd949cf892dabae",
};
const sample = pins["atlas-sample"];
const longReason =
  "Longer than 12,000 residues. UniProt computes no embedding for sequences this long, so this protein has no place on the similarity map.";
const address = (step: StepId, pin = sample) => trailAddress(trailSearch(step, pin));

async function fixture() {
  const { files } = fakeRelease((d) => {
    d.manifest.release = "atlas-sample";
    const sources = d.manifest.sources as Record<string, { name: string }>;
    if (sources.uniprot)
      sources.uniprot.name =
        "UniProt Knowledgebase (Swiss-Prot, human), including its ProtT5 embeddings";
    const [gap] = d.unplaced.rows as { reason: string }[];
    if (gap) gap.reason = longReason;
  });
  const release = await loadRelease("https://data.example/atlas/", { fetch: fakeFetch(files) });
  // Exercise defenses after the digest gate without a dependency on a local data build.
  return { ...release, manifest: { ...release.manifest, sha256: sample } };
}

describe("the p53 and titin evidence", () => {
  it("requires the linked pin, loaded bytes and reviewed profile to agree", async () => {
    const map = await fixture();
    const other = pins["atlas-full"];
    expect(resolveTrail(address("p53", other), map, map.details).kind).toBe("refused");
    expect(
      resolveTrail(
        address("p53"),
        { ...map, manifest: { ...map.manifest, sha256: other } },
        map.details,
      ).kind,
    ).toBe("refused");
    expect(
      resolveTrail(
        address("p53", other),
        { ...map, manifest: { ...map.manifest, sha256: other } },
        map.details,
      ).kind,
    ).toBe("refused");
    const full = {
      ...map,
      manifest: { ...map.manifest, sha256: other, sample: false, release: "atlas-full" },
    };
    expect(resolveTrail(address("p53", other), full, full.details).kind).toBe("ready");
    expect(resolveTrail(address("p53"), map, null).kind).toBe("loading");
    expect(resolveTrail(trailAddress({ focus: "P04637" }), full, full.details).kind).toBe("none");
  });

  it("resolves each accession and renders the sequence length from its record", async () => {
    const map = await fixture();
    for (const [step, length] of [
      ["p53", 555],
      ["titin", 45555],
    ] as const) {
      const proteins = map.details.proteins.map((p) => ({ ...p, length }));
      const state = resolveTrail(address(step), map, { ...map.details, proteins });
      if (state.kind !== "ready") throw new Error("expected checked evidence");
      expect(state.evidence.protein.accession).toBe(step === "p53" ? "P04637" : "Q8WZ42");
      const text = renderToStaticMarkup(createElement(TrailFacts, { evidence: state.evidence }));
      expect(text).toContain(length.toLocaleString("en"));
      if (step === "titin") expect(text).toContain(longReason);
    }
  });

  it("refuses missing, moved and misidentified records and the wrong source", async () => {
    const map = await fixture();
    const d = map.details;
    for (const details of [
      { ...d, rowOf: new Map() },
      { ...d, proteins: d.proteins.toReversed() },
      { ...d, proteins: d.proteins.map((p) => ({ ...p, geneSymbol: "TTN" })) },
      { ...d, proteins: d.proteins.map((p) => ({ ...p, name: null })) },
    ])
      expect(resolveTrail(address("p53"), map, details).kind).toBe("refused");
    for (const sources of [
      [],
      map.manifest.sources.map((s) => ({ ...s, version: "other" })),
      map.manifest.sources.map((s) => ({ ...s, name: "Other data" })),
    ]) {
      expect(
        resolveTrail(address("p53"), { ...map, manifest: { ...map.manifest, sources } }, d).kind,
      ).toBe("refused");
    }
    // A reviewed edition of UniProt's next release needs no change to the code.
    const next = map.manifest.sources.map((s) => ({ ...s, version: "2027_01" }));
    expect(
      resolveTrail(address("p53"), { ...map, manifest: { ...map.manifest, sources: next } }, d)
        .kind,
    ).toBe("ready");
    map.points.y[0] = Number.NaN;
    expect(resolveTrail(address("p53"), map, d).kind).toBe("refused");
  });

  it("requires titin's two missing coordinates and its own reviewed explanation", async () => {
    const map = await fixture();
    const d = map.details;
    const gap = d.unplaced[0];
    if (!gap) throw new Error("missing test gap");
    const gaps: ReleaseDetails["unplacedByRow"][] = [
      new Map(),
      new Map([[gap.row, { ...gap, row: 0 }]]),
      new Map([[gap.row, { ...gap, reasonCode: null }]]),
      new Map([[gap.row, { ...gap, reason: "No explanation available." }]]),
    ];
    for (const unplacedByRow of gaps) {
      expect(resolveTrail(address("titin"), map, { ...d, unplacedByRow }).kind).toBe("refused");
    }
    map.points.y[gap.row] = 0;
    expect(resolveTrail(address("titin"), map, d).kind).toBe("refused");
  });
});

describe("the offline walkthrough", () => {
  it("withholds the pair if either step alone fails", async () => {
    const map = await fixture();
    for (const step of ["p53", "titin"] as const) {
      const broken = step === "p53" ? "P04637" : "Q8WZ42";
      const proteins = map.details.proteins.map((p) =>
        p.accession === broken ? { ...p, geneSymbol: null } : p,
      );
      const details = { ...map.details, proteins };
      expect(resolveTrail(address(step === "p53" ? "titin" : "p53"), map, details).kind).toBe(
        "ready",
      );
      expect(offlineWalkthrough(map, details)).toBeNull();
    }
    expect(offlineWalkthrough(map, null)).toBeNull();
    expect(
      offlineWalkthrough(
        { ...map, manifest: { ...map.manifest, sha256: "a".repeat(64) } },
        map.details,
      ),
    ).toBeNull();
  });

  it("cites the checked fields, rows, source credit and file digests as text", async () => {
    const map = await fixture();
    const sources = map.manifest.sources.map((s) => ({
      ...s,
      attribution: "Swiss-Prot & <sample>",
    }));
    const credited = { ...map, manifest: { ...map.manifest, sources } };
    const proteins = map.details.proteins.map((p) => ({ ...p, length: p.length + 17 }));
    const details = { ...map.details, proteins };
    const copy = offlineWalkthrough(credited, details);
    if (!copy) throw new Error("expected offline reading copy");
    expect(copy.name).toBe(`genomecanvas-p53-titin-atlas-sample-${sample}.html`);
    expect(copy.html).toContain("410 amino acids");
    expect(copy.html).toContain("34,367 amino acids");
    expect(copy.html).toContain("zero-based row 0");
    expect(copy.html).toContain("zero-based row 2");
    expect(copy.html).toContain("x 1.500, y -2.000");
    expect(copy.html).toContain(longReason);
    expect(copy.html).toContain("Swiss-Prot &amp; &lt;sample&gt;");
    expect(copy.html).toContain(sample);
    for (const file of [
      map.manifest.files.proteins,
      map.manifest.files.points,
      map.manifest.files.unplaced,
    ]) {
      expect(copy.html).toContain(file.path);
      expect(copy.html).toContain(file.sha256);
    }
    expect(
      offlineWalkthrough({ ...credited, folder: new URL("https://elsewhere.example/") }, details),
    ).toEqual(copy);
  });
});

describe("walkthrough addresses", () => {
  const valid = writeSearch(trailSearch("titin", sample));
  const parse = (query: string) => trailAddress(parseAtlasSearch(readSearch(query)));
  it("restores a literal complete link and accepts its matching focus", () => {
    expect(parse(valid)).toEqual(address("titin"));
    expect(parse(`${valid}&focus=Q8WZ42`)).toEqual(address("titin"));
  });
  it.each([
    "?trail=p53-titin",
    "?step=titin",
    "?release=",
    valid.replace("titin&release", "other&release"),
    `${valid}&step=titin`,
    `${valid}&release=${sample}`,
    `${valid}&trail=p53-titin`,
    `${valid}&focus=P04637`,
    `${valid}&focus=Q8WZ42&focus=Q8WZ42`,
    valid.replace(sample, "abcdef"),
    valid.replace("p53-titin", "%22p53-titin%22"),
    valid.replace("p53-titin", "unknown"),
  ])("refuses incomplete or ambiguous fields in %s", (query) => {
    expect(parse(query)).toEqual({ kind: "invalid" });
  });
});

describe("the storage folder for a linked edition", () => {
  const base = "https://example.org/some/release/";
  it.each(["atlas-sample", "atlas-full"] as const)(
    "chooses the reviewed %s independently of the current release",
    (profile) => {
      const current = new URL("atlas-full/", base);
      expect(editionFolder(current, reviewedProfile(address("p53", pins[profile]))).href).toBe(
        `${base + profile}/`,
      );
      expect(editionFolder(current, reviewedProfile(address("p53", "0".repeat(64))))).toBe(current);
      expect(editionFolder(current, reviewedProfile(trailAddress({ focus: "P04637" })))).toBe(
        current,
      );
    },
  );

  it("uses the configured sample in a pull request preview", () => {
    const current = new URL("pr-5/", base);
    expect(editionFolder(current, "atlas-sample")).toBe(current);
    expect(editionFolder(current, "atlas-full").href).toBe(`${base}atlas-full/`);
  });
});
