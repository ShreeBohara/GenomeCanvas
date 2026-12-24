import { expect, it } from "vitest";
import { createMemoryBucket } from "./memory-bucket.js";
import { serveRelease } from "./release.js";

const key = "sample/manifest.json";
const url = `https://atlas.test/release/${key}`;
const text = new TextEncoder();
const previous = text.encode('{"version":"A"}');
const next = text.encode('{"version":"longer-B"}');

it("gives each mutable manifest response metadata and bytes from the same snapshot", async () => {
  const a = createMemoryBucket({ [key]: previous });
  const b = createMemoryBucket({ [key]: next });
  const tagA = (await a.head(key))?.httpEtag;
  const tagB = (await b.head(key))?.httpEtag;
  if (!tagA || !tagB) throw new Error("missing fixture snapshots");

  // A writer has replaced the alias after an old listing was retrieved.
  const changing = { head: a.head, get: b.get };
  const whole = await serveRelease(new Request(url), changing);
  expect(whole.status).toBe(200);
  expect(whole.headers.get("ETag")).toBe(tagB);
  expect(whole.headers.get("Content-Length")).toBe(String(next.length));
  expect(new Uint8Array(await whole.arrayBuffer())).toEqual(next);

  const refresh = await serveRelease(
    new Request(url, { headers: { "If-None-Match": tagA } }),
    changing,
  );
  expect(refresh.status).toBe(200);
  expect(refresh.headers.get("ETag")).toBe(tagB);
  expect(new Uint8Array(await refresh.arrayBuffer())).toEqual(next);
  const unchanged = await serveRelease(
    new Request(url, { headers: { "If-None-Match": tagB } }),
    changing,
  );
  expect(unchanged.status).toBe(304);
  expect(unchanged.headers.get("ETag")).toBe(tagB);
  expect(unchanged.body).toBeNull();

  const start = previous.length;
  const range = await serveRelease(
    new Request(url, { headers: { Range: `bytes=${start}-`, "If-Range": tagB } }),
    changing,
  );
  expect(range.status).toBe(206);
  expect(range.headers.get("Content-Range")).toBe(
    `bytes ${start}-${next.length - 1}/${next.length}`,
  );
  expect(range.headers.get("Content-Length")).toBe(String(next.length - start));
  expect(range.headers.get("ETag")).toBe(tagB);
  expect(new Uint8Array(await range.arrayBuffer())).toEqual(next.subarray(start));
  const head = await serveRelease(new Request(url, { method: "HEAD" }), changing);
  expect(head.headers.get("ETag")).toBe(tagA);
  expect(head.headers.get("Content-Length")).toBe(String(previous.length));
  expect(head.body).toBeNull();
});
