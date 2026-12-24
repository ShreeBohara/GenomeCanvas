import { expect, it, vi } from "vitest";
import { loadCuratedRecord, parseCuratedRecord } from "./curated.js";
import { parseManifest } from "./manifest.js";
import { fakeRelease } from "./test-utils.js";

const accession = "P04637";
const base = {
  accession,
  format: "curated-record/1",
  entry_version: 41,
  comments: [],
  subcellular_locations: [],
  diseases: [],
  keywords: [],
  features: [],
};
it("preserves partial endpoints, noncanonical sequences and the evidence behind a computational assertion", () => {
  const record = {
    ...base,
    features: [
      {
        ordinal: 4,
        type: "region of interest",
        location_sequence: "P04637-2",
        begin_status: "unknown",
        end_status: "less than",
        end: 83,
        variation: [],
        evidence: [{ code: "ECO:0000256", source: "RuleBase:RU000001" }],
      },
    ],
  };
  const codes = { "ECO:0000256": "Match to sequence model evidence used in automatic assertion" };
  const parsed = parseCuratedRecord(record, accession, codes);
  expect(parsed.features[0]).toMatchObject({
    begin: { value: null, qualifier: "unknown" },
    end: { value: 83, qualifier: "less than" },
    sequence: "P04637-2",
    evidence: [{ code: "ECO:0000256", label: codes["ECO:0000256"], source: "RuleBase:RU000001" }],
  });
  expect(() => parseCuratedRecord(record, accession, {})).toThrow();
  expect(() => parseCuratedRecord(record, "P38398", codes)).toThrow();
});
it("refuses a partial format and makes no requests for editions that predate the format", async () => {
  const manifest = parseManifest(fakeRelease().manifest);
  const fetch = vi.fn();
  const folder = new URL("https://example.org/saved/");
  expect(await loadCuratedRecord(folder, manifest, 0, accession, { fetch })).toBeNull();
  await expect(
    loadCuratedRecord(
      folder,
      { ...manifest, curatedFiles: { "annotations-0": {} } },
      0,
      accession,
      { fetch },
    ),
  ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
