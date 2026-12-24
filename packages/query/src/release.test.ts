import { describe, expect, it } from "vitest";
import { ReleaseError } from "./errors.js";
import { loadDetails, loadMap, loadRelease, releaseFolder } from "./release.js";
import { type FakeDocuments, fakeFetch, fakeRelease, sha256 } from "./test-utils.js";

const BASE = "https://data.example/release/test/";

type Json = Record<string, unknown>;
type Row = Json & { group: number | null; category: string; accession: string };

async function failure(promise: Promise<unknown>): Promise<ReleaseError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ReleaseError) return error;
    throw error;
  }
  throw new Error("expected a ReleaseError");
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  return (await failure(promise)).code;
}

function load(change?: (d: FakeDocuments) => void) {
  return loadRelease(BASE, { fetch: fakeFetch(fakeRelease(change).files) });
}

const rows = (d: FakeDocuments) => d.proteins.rows as Row[];
const unplacedRows = (d: FakeDocuments) => d.unplaced.rows as Json[];
const groupList = (d: FakeDocuments) => d.groups.groups as Json[];

describe("loadMap, the first stage", () => {
  it("needs only the manifest and the points, and asks for nothing else", async () => {
    const { files, manifest } = fakeRelease();
    const asked: string[] = [];
    const fetcher = fakeFetch(files);
    const map = await loadMap(BASE, {
      fetch: (input, init) => {
        asked.push(String(input).split("/").pop() ?? "");
        return fetcher(input, init);
      },
    });
    expect(map.points.count).toBe(3);
    expect(map.points.placedCount).toBe(2);
    const filesOf = manifest.files as Record<string, { path: string }>;
    expect(asked).toEqual(["manifest.json", filesOf.points?.path]);
  });

  it("binds the parsed manifest to the original bytes including harmless whitespace", async () => {
    const { files, manifest } = fakeRelease();
    const first = await loadMap(BASE, { fetch: fakeFetch(files) });
    const pretty = new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`);
    files.set("manifest.json", pretty);
    const second = await loadMap(BASE, { fetch: fakeFetch(files) });
    expect(second.manifest.sha256).toBe(sha256(pretty));
    expect(second.manifest.sha256).not.toBe(first.manifest.sha256);
    expect(second.manifest.release).toBe(first.manifest.release);
  });

  it("reads the retained bytes after the alias advances and uses the legacy alias only on 404", async () => {
    const { files } = fakeRelease();
    const original = files.get("manifest.json") as Uint8Array;
    const pin = sha256(original);
    const fileName = `manifest.${pin}.json`;
    const options = { manifestPin: pin, fetch: fakeFetch(files) };
    expect((await loadMap(BASE, options)).manifest.fileName).toBe("manifest.json");
    const next = new Uint8Array([...original, 10]);
    files.set("manifest.json", next);
    expect(await codeOf(loadMap(BASE, options))).toBe("edition_not_retained");
    files.set(fileName, original);
    expect((await loadMap(BASE, options)).manifest).toMatchObject({ sha256: pin, fileName });
    expect((await loadMap(BASE, { fetch: options.fetch })).manifest.sha256).toBe(sha256(next));

    // A substituted archive must fail even if the mutable alias happens to match.
    files.set("manifest.json", original);
    files.set(fileName, next);
    const requests: string[] = [];
    expect(
      await codeOf(
        loadMap(BASE, {
          manifestPin: pin,
          fetch: (input, init) => {
            requests.push(String(input));
            return options.fetch(input, init);
          },
        }),
      ),
    ).toBe("manifest_mismatch");
    expect(requests).toEqual([BASE + fileName]);
  });

  it("reads a configured pre-retention mirror and keeps its evidence files together", async () => {
    const { files } = fakeRelease();
    const legacy = new URL("https://data.example/custom/");
    const pin = sha256(files.get("manifest.json") as Uint8Array);
    const options = {
      manifestPin: pin,
      alternateFolder: legacy,
      fetch: async (input: RequestInfo | URL) =>
        String(input).startsWith(legacy.href)
          ? fakeFetch(files)(input)
          : new Response(null, { status: 404 }),
    };
    const map = await loadMap(BASE, options);
    expect(map.folder.href).toBe(legacy.href);
    expect(map.manifest).toMatchObject({ fileName: "manifest.json", sha256: pin });
    expect((await loadDetails(map, options)).rowOf.size).toBe(3);
  });

  it("does not fall back to an alias when the retained manifest responds with a server failure", async () => {
    const urls: string[] = [];
    const pin = "1".repeat(64);
    expect(
      await codeOf(
        loadMap(BASE, {
          manifestPin: pin,
          fetch: async (input) => {
            urls.push(String(input));
            return new Response(null, { status: 503 });
          },
        }),
      ),
    ).toBe("manifest_unreachable");
    expect(urls).toEqual([`${BASE}manifest.${pin}.json`]);
  });

  it("draws nothing when a later file is missing, but the map itself still loads", async () => {
    const { files, manifest } = fakeRelease();
    files.delete((manifest.files as { proteins: { path: string } }).proteins.path);
    const map = await loadMap(BASE, { fetch: fakeFetch(files) });
    expect(map.manifest.placedCount).toBe(2);
    expect(await codeOf(loadDetails(map, { fetch: fakeFetch(files) }))).toBe("file_unreachable");
  });
});

describe("loadRelease", () => {
  it("lines the index, the groups and the unplaced list up with the points", async () => {
    const release = await load();
    const { details } = release;
    expect(details.proteins.map((p) => p.geneSymbol)).toEqual(["TP53", "BRCA1", "TTN"]);
    expect(details.proteins.map((p) => p.category)).toEqual(Array.from(release.points.category));
    expect(details.unplacedByRow.get(2)?.accession).toBe("Q8WZ42");
    expect(details.rowOf.get(details.proteins[1]?.accession ?? ("" as never))).toBe(1);
    expect(details.groupByNumber.get(0)?.label).toBe("DNA damage");
  });

  it("says when the manifest cannot be fetched", async () => {
    expect(await codeOf(loadRelease(BASE, { fetch: fakeFetch(new Map()) }))).toBe(
      "manifest_unreachable",
    );
  });

  it("says when the network fails outright", async () => {
    const failing: typeof fetch = async () => {
      throw new TypeError("network down");
    };
    expect(await codeOf(loadRelease(BASE, { fetch: failing }))).toBe("manifest_unreachable");
  });

  it("rejects a file whose length disagrees with the manifest", async () => {
    const { files, manifest } = fakeRelease();
    const path = (manifest.files as { points: { path: string } }).points.path;
    const whole = files.get(path) as Uint8Array;
    files.set(path, whole.slice(0, whole.byteLength - 3));
    expect(await codeOf(loadRelease(BASE, { fetch: fakeFetch(files) }))).toBe("length_mismatch");
  });

  it("rejects a file whose content does not match its hash", async () => {
    const { files, manifest } = fakeRelease();
    const path = (manifest.files as { groups: { path: string } }).groups.path;
    const changed = (files.get(path) as Uint8Array).slice();
    changed[20] = (changed[20] ?? 0) ^ 0x01;
    files.set(path, changed);
    expect(await codeOf(loadRelease(BASE, { fetch: fakeFetch(files) }))).toBe("hash_mismatch");
  });

  it("rejects a manifest that is not JSON", async () => {
    const files = new Map([["manifest.json", new TextEncoder().encode("{not json")]]);
    expect(await codeOf(loadRelease(BASE, { fetch: fakeFetch(files) }))).toBe("manifest_invalid");
  });

  it("rejects points whose placed count disagrees with the manifest", async () => {
    expect(
      await codeOf(
        load((d) => {
          d.points[2] = [3, 3, 2];
        }),
      ),
    ).toBe("inconsistent");
  });
});

describe("the cross-checks between files", () => {
  it.each<[string, (d: FakeDocuments) => void, string]>([
    [
      "an index in a different order from the points",
      (d) => {
        const r = rows(d);
        d.proteins.rows = [r[1], r[0], r[2]];
      },
      "accession order",
    ],
    [
      "an unplaced list longer than the rows without a position",
      (d) => {
        unplacedRows(d).unshift({
          accession: "P04637",
          reason: "x",
          reason_code: "unexplained",
          row: 0,
          same_gene_placed: [],
        });
      },
      "listed as not placed",
    ],
    [
      "an unplaced list naming a placed row instead of the unplaced one",
      (d) => {
        Object.assign(unplacedRows(d)[0] as Json, { row: 1, accession: "P38398" });
      },
      "which has a position",
    ],
    [
      "an unplaced list that names another accession for the row",
      (d) => {
        Object.assign(unplacedRows(d)[0] as Json, { accession: "P38398" });
      },
      "the index disagrees",
    ],
    [
      "an unplaced protein with a group",
      (d) => {
        (rows(d)[2] as Row).group = 0;
        (groupList(d)[0] as Json).size = 3;
      },
      "has a group and no position",
    ],
    [
      "a placed protein without a group",
      (d) => {
        (rows(d)[0] as Row).group = null;
        (groupList(d)[0] as Json).size = 1;
      },
      "has a position and no group",
    ],
    [
      "a colour class in the index that the points do not have",
      (d) => {
        (rows(d)[0] as Row).category = "enzyme";
      },
      "colour class",
    ],
    [
      "a group the groups file does not list",
      (d) => {
        (rows(d)[0] as Row).group = 7;
        (groupList(d)[0] as Json).size = 1;
      },
      "not listed",
    ],
    [
      "a group whose size is not its members",
      (d) => {
        (groupList(d)[0] as Json).size = 5;
      },
      "members",
    ],
    [
      "a same-gene protein that is not placed",
      (d) => {
        (unplacedRows(d)[0] as Json).same_gene_placed = ["Q8WZ42"];
      },
      "not a placed protein",
    ],
  ])("refuses %s", async (_, change, detail) => {
    const error = await failure(load(change));
    expect(["inconsistent", "index_invalid"]).toContain(error.code);
    expect(error.detail).toContain(detail);
  });

  it("refuses a group label with no name behind it", async () => {
    expect(
      await codeOf(
        load((d) => {
          (groupList(d)[0] as Json).name = null;
        }),
      ),
    ).toBe("groups_invalid");
  });
});

describe("releaseFolder", () => {
  it("adds the trailing slash a folder needs", () => {
    expect(releaseFolder("https://data.example/release/test").href).toBe(BASE);
    expect(releaseFolder(BASE).href).toBe(BASE);
  });
});
