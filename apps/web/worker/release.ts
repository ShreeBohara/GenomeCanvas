// Release files, served from R2 under /release/<release>/<file>. Cloudflare's
// static-asset host ignores byte ranges, and the Parquet readers of Phase 2 need
// them, so release data comes through here rather than from the app's assets.
import {
  GZIP_TRANSFER,
  gzipObjectKey,
  MANIFEST_FILE,
  REVALIDATE_CACHE_CONTROL,
  releaseFileHeaders,
  releaseObjectKey,
} from "@genomecanvas/protocol";
import type { ReleaseBucket } from "./bucket.js";
import { contentRange, parseRange, sliceBody } from "./range.js";

export const RELEASE_PREFIX = "/release/";

function notFound(): Response {
  return Response.json({ error: "not_found" }, { status: 404 });
}

/**
 * The bucket key a request path names, or null. The raw path is split as it
 * arrived, with nothing decoded, so `%2F` or `%2e%2e` can never become a slash
 * or a climb; both parts must then pass the shared naming rule.
 */
export function keyForPath(pathname: string): string | null {
  if (!pathname.startsWith(RELEASE_PREFIX)) return null;
  const parts = pathname.slice(RELEASE_PREFIX.length).split("/");
  if (parts.length !== 2) return null;
  const [release = "", file = ""] = parts;
  return releaseObjectKey(release, file);
}

/** Whether any entity tag listed in an If-None-Match header names this object. */
function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (header === null) return false;
  if (header.trim() === "*") return true;
  // Weak comparison (RFC 9110, section 13.1.2): W/ prefixes are ignored.
  const bare = (tag: string) => tag.trim().replace(/^W\//, "");
  const wanted = bare(etag);
  return header.split(",").some((tag) => bare(tag) === wanted);
}

export async function serveRelease(request: Request, bucket: ReleaseBucket): Promise<Response> {
  const url = new URL(request.url);
  const key = keyForPath(url.pathname);
  if (key === null) return notFound();

  if (request.method !== "GET" && request.method !== "HEAD") {
    return Response.json(
      { error: "method_not_allowed" },
      { status: 405, headers: { Allow: "GET, HEAD" } },
    );
  }

  // keyForPath has already accepted the name, so this only narrows the type.
  const fileName = key.slice(key.indexOf("/") + 1);
  const rule = releaseFileHeaders(fileName);
  if (rule === null) return notFound();

  // A publisher can replace the alias at any time. Use one snapshot for a
  // mutable GET, including any validation or slicing requested by the client.
  const mutableGet = fileName === MANIFEST_FILE && request.method === "GET";
  const snapshot = mutableGet ? await bucket.get(key) : null;
  const rawObject = mutableGet ? snapshot : await bucket.head(key);
  if (rawObject === null) return notFound();

  // An explicit transfer URL lets old servers return identity bytes and keeps
  // proxies from transparently decoding a faster representation in transit.
  const encoding = url.searchParams.getAll(GZIP_TRANSFER.parameter);
  const gzipKey =
    encoding.length === 1 && encoding[0] === GZIP_TRANSFER.value
      ? gzipObjectKey(key, rawObject.size)
      : null;
  const gzipHead = gzipKey === null ? null : await bucket.head(gzipKey);
  const gzip = gzipHead !== null && gzipHead.size > 0 && gzipHead.size < rawObject.size;
  const object = gzip ? gzipHead : rawObject;
  const bodyKey = gzip && gzipKey !== null ? gzipKey : key;

  const headers = new Headers({
    "Accept-Ranges": gzipKey === null ? "bytes" : "none",
    "Cache-Control": gzipKey !== null && !gzip ? REVALIDATE_CACHE_CONTROL : rule.cacheControl,
    "Content-Type": gzip ? GZIP_TRANSFER.mediaType : rule.contentType,
    ETag: object.httpEtag,
  });
  if (matchesIfNoneMatch(request.headers.get("If-None-Match"), object.httpEtag)) {
    void snapshot?.body.cancel().catch(() => {});
    headers.delete("Content-Type");
    return new Response(null, { status: 304, headers });
  }

  const ifRange = request.headers.get("If-Range");
  const rangeHeader =
    gzipKey === null && (ifRange === null || ifRange === rawObject.httpEtag)
      ? request.headers.get("Range")
      : null;
  const range = parseRange(rangeHeader, object.size);
  if (range.kind === "unsatisfiable") {
    void snapshot?.body.cancel().catch(() => {});
    headers.set("Content-Range", `bytes */${object.size}`);
    headers.delete("Content-Type");
    return new Response(null, { status: 416, headers });
  }

  const status = range.kind === "range" ? 206 : 200;
  const length = range.kind === "range" ? range.length : object.size;
  headers.set("Content-Length", String(length));
  if (range.kind === "range") {
    headers.set("Content-Range", contentRange(range.offset, range.length, object.size));
  }

  const init = { status, headers };
  if (request.method === "HEAD") return new Response(null, init);
  if (snapshot !== null) {
    const body = range.kind === "range" ? sliceBody(snapshot.body, range) : snapshot.body;
    return new Response(body, init);
  }

  // The remaining objects are immutable, so the checked range can go to R2.
  const body = await bucket.get(
    bodyKey,
    range.kind === "range" ? { range: { offset: range.offset, length: range.length } } : {},
  );
  // Gone between the two calls: answer as if it had never been there.
  if (body === null) return notFound();
  return new Response(body.body, init);
}
