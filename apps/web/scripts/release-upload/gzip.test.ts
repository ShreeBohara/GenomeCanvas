import { gunzipSync, gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { applyPlan } from "./apply.js";
import { planUpload, sha256Hex } from "./plan.js";
import { fakeRelease } from "./test-release.js";

const options = { release: "sample", bucket: "releases" };
const files = fakeRelease(70_000);
const plan = planUpload(files, options);
const compressed = plan.objects.find(({ gzipSource }) => gzipSource !== undefined);
const original = plan.objects.find(({ key }) => key.startsWith("sample/proteins."));
if (!compressed || !original) throw new Error("expected both protein index representations");

it("plans an immutable deterministic gzip sibling from verified bytes before the manifest", () => {
  const next = planUpload(files, options);
  expect(next).toEqual(plan);
  expect(compressed.key).toBe(`gzip-v1/${original.key}`);
  expect(compressed.sha256).toBe(sha256Hex(compressed.bytes));
  expect(compressed.size).toBeLessThan(original.size);
  expect(new Uint8Array(gunzipSync(compressed.bytes))).toEqual(original.bytes);
  expect(plan.objects.indexOf(compressed)).toBeLessThan(plan.objects.length - 1);
  const source = files.find(({ name }) => name === "manifest.json");
  expect(plan.objects.at(-1)?.bytes).toEqual(source?.bytes);
  expect(planUpload(fakeRelease(), options).objects.some(({ gzipSource }) => gzipSource)).toBe(
    false,
  );
});

it("accepts an existing sidecar encoded differently when it restores exactly the same bytes", async () => {
  const alternate = gzipSync(original.bytes, { level: 1 });
  expect(sha256Hex(alternate)).not.toBe(compressed.sha256);
  const storage = new Map<string, Uint8Array>([[compressed.key, new Uint8Array(alternate)]]);
  const outcomes = await applyPlan(
    plan,
    {
      async read(key) {
        return storage.get(key) ?? null;
      },
      async write(object) {
        storage.set(object.key, object.bytes);
      },
    },
    () => {},
  );
  expect(outcomes.get(compressed.key)).toBe("already there");
  expect(storage.get(compressed.key)).toEqual(new Uint8Array(alternate));
});

it("stops before publishing when a generated sidecar is stored incorrectly", async () => {
  const storage = new Map<string, Uint8Array>();
  await expect(
    applyPlan(
      plan,
      {
        async read(key) {
          return storage.get(key) ?? null;
        },
        async write(object) {
          storage.set(
            object.key,
            object.key === compressed.key ? object.bytes.slice(1) : object.bytes,
          );
        },
      },
      () => {},
    ),
  ).rejects.toThrow(`${compressed.key} did not read back as written`);
  expect(storage.has(original.key)).toBe(true);
  expect(storage.has("sample/manifest.json")).toBe(false);
});
