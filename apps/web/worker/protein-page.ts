import { proteinPageTitle } from "../src/protein-page-title.js";
import { configuredReleaseUrl } from "../src/release-base-url.js";
import type { ReleaseBucket } from "./bucket.js";
import { type ProteinPreview, readProteinPreview } from "./protein-preview-data.js";
import { contentRange, parseRange } from "./range.js";

export interface ShellAssets {
  fetch(request: Request): Promise<Response>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function recordHead(preview: ProteinPreview, url: URL): string {
  if (preview.status === "unavailable") {
    return '<title>Protein record unavailable · GenomeCanvas</title>\n<meta name="description" content="This protein record could not be verified in the requested atlas edition.">';
  }
  const title = escapeHtml(proteinPageTitle(preview.name, preview.accession, preview.sample));
  const socialTitle = escapeHtml(
    `${preview.sample ? "Sample" : "Full"} atlas · ${preview.name} (${preview.accession})`,
  );
  const edition = `${url.searchParams.has("release") ? "Saved" : "Current"} ${preview.sample ? "sample" : "full"} atlas edition ${preview.sha256.slice(0, 12)}`;
  const description = escapeHtml(
    `${edition}. Curated protein record from UniProt ${preview.version}.`,
  );
  const canonical = new URL(`/p/${preview.accession}`, url.origin);
  canonical.search = url.search;
  const recordUrl = escapeHtml(canonical.href);
  const image = escapeHtml(new URL("/protein-preview-mark.png", url.origin).href);
  return `<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${socialTitle}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${recordUrl}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${socialTitle}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta property="og:site_name" content="GenomeCanvas">
<meta property="og:image:alt" content="GenomeCanvas atlas mark">
<meta name="twitter:image:alt" content="GenomeCanvas atlas mark">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="400">
<meta property="og:image:height" content="400">
<link rel="canonical" href="${recordUrl}">`;
}

function accessionFromPath(path: string): string {
  try {
    return decodeURIComponent(path.slice("/p/".length).replace(/\/$/, ""));
  } catch {
    return "";
  }
}

export async function serveProteinPage(
  request: Request,
  assets: ShellAssets,
  bucket: ReleaseBucket,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });

  const url = new URL(request.url);
  // Fetch the complete app shell. A caller's Range and validators refer to the
  // personalized document, not the independently cached static asset.
  const shell = await assets.fetch(
    new Request(new URL("/", url), { headers: { Accept: "text/html" } }),
  );
  if (!shell.ok)
    return new Response(request.method === "HEAD" ? null : shell.body, { status: shell.status });
  const template = await shell.text();
  const defaults = /<!-- atlas-head -->[\s\S]*?<!-- \/atlas-head -->/;
  if (!defaults.test(template) || !template.includes("<head>")) {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  let preview: ProteinPreview = { status: "unavailable", httpStatus: 503 };
  try {
    const baseUrl = configuredReleaseUrl(url.origin);
    if (baseUrl.origin === url.origin)
      preview = await readProteinPreview(
        accessionFromPath(url.pathname),
        url.search,
        baseUrl,
        bucket,
      );
  } catch {
    // A misconfigured URL or a failed bucket read still leaves the browser its recovery path.
  }
  // Vite inserts its dev client at the opening of the head. Put the metadata
  // ahead of it so a crawler fetching a small byte range sees the same record.
  const html = template
    .replace(defaults, "")
    .replace("<head>", () => `<head>\n<meta charset="utf-8">\n${recordHead(preview, url)}`);
  const bytes = new TextEncoder().encode(html);
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Accept-Ranges": "bytes",
    "Content-Length": String(bytes.length),
  });
  const status = preview.status === "ready" ? 200 : preview.httpStatus;
  if (request.method === "HEAD") return new Response(null, { status, headers });
  if (status === 200 && !request.headers.has("If-Range")) {
    const range = parseRange(request.headers.get("Range"), bytes.length);
    if (range.kind === "unsatisfiable") {
      headers.set("Content-Range", `bytes */${bytes.length}`);
      headers.set("Content-Length", "0");
      return new Response(null, { status: 416, headers });
    }
    if (range.kind === "range") {
      headers.set("Content-Range", contentRange(range.offset, range.length, bytes.length));
      headers.set("Content-Length", String(range.length));
      return new Response(bytes.subarray(range.offset, range.offset + range.length), {
        status: 206,
        headers,
      });
    }
  }
  return new Response(bytes, { status, headers });
}
