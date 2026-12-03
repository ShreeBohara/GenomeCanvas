import { archivedManifestName, MANIFEST_FILE } from "@genomecanvas/protocol";
import { describe, expect, it } from "vitest";
import { type FakeDocuments, fakeRelease, sha256 } from "../../../packages/query/src/test-utils.js";
import type { ReleaseBucket } from "./bucket.js";
import { createMemoryBucket } from "./memory-bucket.js";
import { readProteinPreview } from "./protein-preview-data.js";

const base = new URL("https://atlas.example/release/atlas-sample/");
const sample = "atlas-sample";
const full = "atlas-full";
const accession = "P38398";

function edition(
  folder: string,
  name: string | null,
  version: string,
  profile: typeof sample | typeof full = sample,
  change?: (docs: FakeDocuments) => void,
) {
  const { files } = fakeRelease((docs) => {
    const rows = docs.proteins.rows as { name: string | null; gene_symbol: string | null }[];
    const record = rows[1];
    if (!record) throw new Error("Missing fixture row");
    record.name = name;
    const sources = docs.manifest.sources as { uniprot: { version: string } };
    sources.uniprot.version = version;
    docs.manifest.release = profile;
    docs.manifest.sample = profile === sample;
    docs.manifest.profile = profile === sample ? "sample" : "full";
    change?.(docs);
  });
  const manifest = files.get(MANIFEST_FILE);
  const index = [...files.keys()].find((key) => key.startsWith("proteins."));
  if (!manifest || !index) throw new Error("Fixture lacks its identity evidence");
  const digest = sha256(manifest);
  const archive = archivedManifestName(digest);
  files.set(archive, manifest);
  const objects: Record<string, Uint8Array> = Object.fromEntries(
    [...files].map(([file, bytes]) => [`${folder}/${file}`, bytes]),
  );
  return {
    objects,
    digest,
    archive: `${folder}/${archive}`,
    index: `${folder}/${index}`,
    pin: `?edition=${profile}&release=${digest}`,
  };
}

const unavailable = (httpStatus: number) => ({ status: "unavailable", httpStatus });

describe("verified protein previews", () => {
  it("reads only identity evidence, rechecks the alias, and keeps an exact older preview", async () => {
    const old = edition(sample, "First record", "fixture-one");
    const next = edition(sample, "Revised record", "fixture-two");
    const bucket = createMemoryBucket(old.objects);
    const read = (query: string) => readProteinPreview(accession, query, base, bucket);

    expect(await read("")).toEqual({
      status: "ready",
      name: "First record",
      accession,
      sample: true,
      version: "fixture-one",
      sha256: old.digest,
    });
    expect(bucket.calls).toEqual([`get ${sample}/manifest.json`, `get ${old.index}`]);
    bucket.calls.length = 0;
    expect(await readProteinPreview("P99999", "", base, bucket)).toEqual(unavailable(404));
    expect(bucket.calls).toEqual([`get ${sample}/manifest.json`]);
    Object.assign(old.objects, next.objects);
    expect(await read("")).toEqual({
      status: "ready",
      name: "Revised record",
      accession,
      sample: true,
      version: "fixture-two",
      sha256: next.digest,
    });
    bucket.calls.length = 0;
    expect(await read(old.pin)).toMatchObject({
      name: "First record",
      version: "fixture-one",
      sha256: old.digest,
    });
    expect(bucket.calls).toEqual([`get ${old.archive}`, `get ${old.index}`]);
  });

  it("opens a sample in its configured preview and a full record in the canonical sibling", async () => {
    const preview = new URL("../pr-45", base);
    const local = edition("pr-45", null, "preview");
    const canonical = edition(full, "Full record", "full-source", full);
    const bucket = createMemoryBucket({ ...local.objects, ...canonical.objects });
    expect(await readProteinPreview(accession, local.pin, preview, bucket)).toMatchObject({
      status: "ready",
      name: "BRCA1",
      version: "preview",
      sample: true,
      sha256: local.digest,
    });
    expect(await readProteinPreview(accession, canonical.pin, preview, bucket)).toMatchObject({
      status: "ready",
      name: "Full record",
      version: "full-source",
      sample: false,
      sha256: canonical.digest,
    });
    expect(bucket.calls).toEqual([
      `get ${local.archive}`,
      `get ${local.index}`,
      `get ${canonical.archive}`,
      `get ${canonical.index}`,
    ]);
    bucket.calls.length = 0;
    expect(await readProteinPreview(accession, "", preview, bucket)).toMatchObject({
      name: "BRCA1",
    });
    expect(await readProteinPreview(accession, canonical.pin, preview, bucket)).toMatchObject({
      name: "Full record",
    });
    expect(bucket.calls).toEqual(["get pr-45/manifest.json", `get ${canonical.archive}`]);
  });

  it("accepts an exact alias on the configured mirror only when the primary edition is absent", async () => {
    const mirrorUrl = new URL("../mirror/", base);
    const mirror = edition("mirror", null, "mirror-source", full, (docs) => {
      const rows = docs.proteins.rows as { gene_symbol: string | null }[];
      const record = rows[1];
      if (record) record.gene_symbol = null;
    });
    delete mirror.objects[mirror.archive];
    const bucket = createMemoryBucket(mirror.objects);
    expect(await readProteinPreview(accession, mirror.pin, mirrorUrl, bucket)).toMatchObject({
      status: "ready",
      name: accession,
      version: "mirror-source",
      sample: false,
    });
    const requested = `${full}/${archivedManifestName(mirror.digest)}`;
    expect(bucket.calls).toEqual([
      `get ${requested}`,
      `get ${full}/manifest.json`,
      `get ${mirror.archive}`,
      "get mirror/manifest.json",
      `get ${mirror.index}`,
    ]);
    mirror.objects[requested] = new Uint8Array(0);
    bucket.calls.length = 0;
    expect(await readProteinPreview(accession, mirror.pin, mirrorUrl, bucket)).toEqual(
      unavailable(503),
    );
    expect(bucket.calls).toEqual([`get ${requested}`]);
  });

  it("rejects ambiguous pins, malformed accessions and unsupported storage paths before reading", async () => {
    const bucket = createMemoryBucket({});
    const digest = "0".repeat(64);
    for (const query of [
      `?edition=atlas-sample&release=${digest}&release=${digest}`,
      `?edition=atlas-sample&release="${digest}"`,
      `?edition=atlas-sample&release=${digest}&extra=x`,
      `?edition=../outside&release=${digest}`,
      "?edition=atlas-full",
    ])
      expect(await readProteinPreview(accession, query, base, bucket)).toEqual(unavailable(400));
    expect(await readProteinPreview("BRCA1", "", base, bucket)).toEqual(unavailable(400));
    expect(await readProteinPreview(accession, "", new URL("/assets/", base), bucket)).toEqual(
      unavailable(503),
    );
    expect(bucket.calls).toEqual([]);
    expect(
      await readProteinPreview(accession, `?edition=atlas-sample&release=${digest}`, base, bucket),
    ).toEqual(unavailable(404));
    expect(await readProteinPreview(accession, "", base, bucket)).toEqual(unavailable(503));
  });

  it("requires the cited UniProt source and the requested edition before loading identity rows", async () => {
    const noSource = edition(sample, "Should be refused", "missing", sample, (docs) => {
      const { uniprot } = docs.manifest.sources as Record<string, unknown>;
      docs.manifest.sources = { other: uniprot };
    });
    const wrongProfile = edition(sample, "Wrong sample flag", "different", full);
    for (const release of [noSource, wrongProfile]) {
      const bucket = createMemoryBucket(release.objects);
      expect(await readProteinPreview(accession, "", base, bucket)).toEqual(unavailable(503));
      expect(bucket.calls).not.toContain(`get ${release.index}`);
    }
  });

  it("rejects corrupted bytes and internally invalid indexes, and retries after a failed read", async () => {
    const good = edition(sample, "Verified", "valid");
    const badData = edition(sample, "Invented", "valid");
    const badRows = edition(sample, "Valid bytes", "invalid-rows", sample, (docs) => {
      docs.manifest.row_count = 4;
    });
    const objects = { ...good.objects };
    const corrupt = badData.objects[badData.index];
    if (!corrupt) throw new Error("Missing tampered bytes");
    objects[good.index] = corrupt;
    const bucket = createMemoryBucket(objects);
    expect(await readProteinPreview(accession, "", base, bucket)).toEqual(unavailable(503));
    Object.assign(objects, good.objects);
    expect(await readProteinPreview(accession, "", base, bucket)).toMatchObject({
      name: "Verified",
    });
    expect(
      await readProteinPreview(accession, "", base, createMemoryBucket(badRows.objects)),
    ).toEqual(unavailable(503));
  });

  it("keeps each concurrent cold read in its own request", async () => {
    const good = edition(sample, "Verified", "parallel");
    const store = createMemoryBucket(good.objects);
    const delayed = new TransformStream<Uint8Array, Uint8Array>();
    let announceRead = () => {};
    const firstIndexRead = new Promise<void>((resolve) => {
      announceRead = resolve;
    });
    let delayFirst = true;
    const bucket: ReleaseBucket = {
      head: store.head,
      async get(key) {
        if (key === good.index && delayFirst) {
          delayFirst = false;
          announceRead();
          return { size: 0, httpEtag: '"empty"', body: delayed.readable };
        }
        return store.get(key);
      },
    };
    const first = readProteinPreview(accession, good.pin, base, bucket);
    await firstIndexRead;
    try {
      expect(await readProteinPreview(accession, good.pin, base, bucket)).toMatchObject({
        name: "Verified",
      });
    } finally {
      await delayed.writable.close();
    }
    expect(await first).toEqual(unavailable(503));
  });

  it("never serves one bucket's or folder's cached identity for another copy of the same edition", async () => {
    const good = edition(sample, "Checked copy", "shared");
    const broken = edition("pr-8", "Checked copy", "shared");
    delete broken.objects[broken.index];
    const stores = { ...good.objects, ...broken.objects };
    const bucket = createMemoryBucket(stores);
    expect(await readProteinPreview(accession, "", base, bucket)).toMatchObject({
      name: "Checked copy",
    });
    const otherBucket = createMemoryBucket({ ...good.objects, [good.index]: new Uint8Array(0) });
    expect(await readProteinPreview(accession, "", base, otherBucket)).toEqual(unavailable(503));
    expect(await readProteinPreview(accession, "", new URL("../pr-8/", base), bucket)).toEqual(
      unavailable(503),
    );
  });
});
