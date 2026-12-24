import { gunzipSync, gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { createMemoryBucket } from "./memory-bucket.js";
import { serveRelease } from "./release.js";

const key = "full/proteins.1234567890abcdef.json";
const url = `https://atlas.test/release/${key}`;
const encodedUrl = `${url}?encoding=gzip`;
const raw = new TextEncoder().encode(`{"rows":[]}\n${" ".repeat(70_000)}`);
const gzip = new Uint8Array(gzipSync(raw));
const sibling = `gzip-v1/${key}`;

it("serves checked gzip bytes at their own URL without HTTP re-encoding", async () => {
  const bucket = createMemoryBucket({ [key]: raw, [sibling]: gzip });
  const response = await serveRelease(new Request(encodedUrl), bucket);
  expect(response.status).toBe(200);
  expect(response.headers.has("Content-Encoding")).toBe(false);
  expect(response.headers.get("Content-Length")).toBe(String(gzip.byteLength));
  expect(response.headers.get("Content-Type")).toBe("application/gzip");
  expect(response.headers.get("Accept-Ranges")).toBe("none");
  const body = new Uint8Array(await response.arrayBuffer());
  expect(body).toEqual(gzip);
  expect(new Uint8Array(gunzipSync(body))).toEqual(raw);
  const tag = response.headers.get("ETag");
  if (tag === null) throw new Error("the variant has no ETag");

  const noBody = await serveRelease(
    new Request(encodedUrl, { headers: { "If-None-Match": tag } }),
    bucket,
  );
  expect(noBody.status).toBe(304);
  const head = await serveRelease(new Request(encodedUrl, { method: "HEAD" }), bucket);
  expect(head.headers.get("ETag")).toBe(tag);
  expect(head.headers.get("Content-Length")).toBe(String(gzip.byteLength));
  expect(head.body).toBeNull();
  const range = await serveRelease(
    new Request(encodedUrl, { headers: { Range: "bytes=1-8" } }),
    bucket,
  );
  expect(range.status).toBe(200);
  expect(new Uint8Array(await range.arrayBuffer())).toEqual(gzip);
});

it("keeps identity downloads and protects raw ranges from the wrong variant tag", async () => {
  const bucket = createMemoryBucket({ [key]: raw, [sibling]: gzip });
  const identity = await serveRelease(
    new Request(url, { headers: { "Accept-Encoding": "gzip" } }),
    bucket,
  );
  const tag = identity.headers.get("ETag");
  expect(identity.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
  expect(new Uint8Array(await identity.arrayBuffer())).toEqual(raw);
  expect(bucket.calls).toEqual([`head ${key}`, `get ${key}`]);

  const encodedHead = await serveRelease(new Request(encodedUrl, { method: "HEAD" }), bucket);
  const encodedTag = encodedHead.headers.get("ETag");
  if (tag === null || encodedTag === null) throw new Error("missing representation ETag");
  expect(tag).not.toBe(encodedTag);
  for (const ifRange of [encodedTag, `W/${tag}`, tag]) {
    const range = await serveRelease(
      new Request(url, { headers: { Range: "bytes=1-8", "If-Range": ifRange } }),
      bucket,
    );
    const partial = ifRange === tag;
    expect(range.status).toBe(partial ? 206 : 200);
    expect(range.headers.get("Content-Range")).toBe(partial ? `bytes 1-8/${raw.length}` : null);
    expect(range.headers.get("ETag")).toBe(tag);
    expect(new Uint8Array(await range.arrayBuffer())).toEqual(partial ? raw.subarray(1, 9) : raw);
  }
});

it("returns original bytes when a prior release has no gzip sibling", async () => {
  const response = await serveRelease(new Request(encodedUrl), createMemoryBucket({ [key]: raw }));
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-cache");
  expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(raw);
});
