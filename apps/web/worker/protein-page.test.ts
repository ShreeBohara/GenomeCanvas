import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index.js";
import { createMemoryBucket } from "./memory-bucket.js";
import { readProteinPreview } from "./protein-preview-data.js";

vi.mock("./protein-preview-data.js", () => ({ readProteinPreview: vi.fn() }));
const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const root = "https://atlas.example";
const accession = "P04637";
const sha256 = "af".repeat(32);
const query = `?edition=atlas-full&release=${sha256}`;
const ready = {
  status: "ready",
  name: 'α & β "λ" <$&>',
  accession,
  sample: false,
  version: 'source "<v>&',
  sha256,
} as const;

function shell() {
  return {
    RELEASES: createMemoryBucket({}),
    ASSETS: {
      fetch: vi.fn(
        async (_request: Request) =>
          new Response(template, {
            headers: {
              etag: '"static"',
              "content-length": "12",
              "last-modified": "Thu, 01 Jan 1970 00:00:00 GMT",
            },
          }),
      ),
    },
  };
}

function request(suffix = "", init: RequestInit = {}) {
  return new Request(`${root}/p/${accession}${suffix}`, init);
}

describe("protein page HTTP response", () => {
  beforeEach(() => {
    vi.mocked(readProteinPreview).mockReset().mockResolvedValue(ready);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("serves literal release values and one title in the real shell, including exact saved links", async () => {
    const env = shell();
    vi.stubEnv("VITE_RELEASE_BASE_URL", "/release/pr-825/");
    const response = await worker.fetch(
      request(query, { headers: { "If-None-Match": '"static"' } }),
      env,
    );
    expect(readProteinPreview).toHaveBeenCalledWith(
      accession,
      query,
      new URL("/release/pr-825/", root),
      env.RELEASES,
    );
    const [shellRequest] = env.ASSETS.fetch.mock.calls[0] ?? [];
    expect(shellRequest?.url).toBe(`${root}/`);
    expect(shellRequest?.headers.has("if-none-match")).toBe(false);
    expect(response.status).toBe(200);
    const bytes = await response.arrayBuffer();
    expect(response.headers.get("content-length")).toBe(String(bytes.byteLength));
    expect(response.headers.has("etag")).toBe(false);
    expect(response.headers.has("last-modified")).toBe(false);
    const html = new TextDecoder().decode(bytes);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain(
      "<title>α &amp; β &quot;λ&quot; &lt;$&amp;&gt; · P04637 · Full atlas · GenomeCanvas</title>",
    );
    const socialTitle = "Full atlas · α &amp; β &quot;λ&quot; &lt;$&amp;&gt; (P04637)";
    expect(html).toContain(`property="og:title" content="${socialTitle}"`);
    expect(html).toContain(`name="twitter:title" content="${socialTitle}"`);
    expect(html).toContain('property="og:site_name" content="GenomeCanvas"');
    expect(html).toContain(
      "Saved full atlas edition afafafafafaf. Curated protein record from UniProt source &quot;&lt;v&gt;&amp;.",
    );
    expect(html).toContain(
      `property="og:url" content="${root}/p/${accession}?edition=atlas-full&amp;release=${sha256}"`,
    );
    expect(html).toContain(`name="twitter:image" content="${root}/protein-preview-mark.png"`);
    expect(html).toContain('<script type="module" src="/src/main.tsx">');
  });

  it("keeps current links unpinned and declines profiles on another origin", async () => {
    vi.mocked(readProteinPreview).mockResolvedValue({ ...ready, sample: true });
    const bare = await (await worker.fetch(request(), shell())).text();
    expect(bare).toContain("Current sample atlas edition");
    expect(bare).toContain(`rel="canonical" href="${root}/p/${accession}"`);
    vi.stubEnv("VITE_RELEASE_BASE_URL", "https://other.example/release/atlas-full/");
    const external = await worker.fetch(request(), shell());
    expect(external.status).toBe(503);
    expect(await external.text()).not.toContain("og:title");
    expect(readProteinPreview).toHaveBeenCalledTimes(1);
  });

  it("computes ranges and HEAD against encoded HTML, independent of static validators", async () => {
    const env = shell();
    const full = new Uint8Array(await (await worker.fetch(request(), env)).arrayBuffer());
    const headers = { Range: "bytes=0-1023", "If-None-Match": '"static"' };
    const range = await worker.fetch(request("", { headers }), env);
    expect(range.status).toBe(206);
    expect(range.headers.get("content-range")).toBe(`bytes 0-1023/${full.length}`);
    expect(range.headers.get("content-length")).toBe("1024");
    const part = new Uint8Array(await range.arrayBuffer());
    expect(part).toEqual(full.slice(0, 1024));
    expect(new TextDecoder().decode(part)).toContain('name="twitter:card" content="summary"');
    const head = await worker.fetch(request("", { method: "HEAD", headers }), env);
    expect(head.status).toBe(200);
    expect(head.headers.get("content-length")).toBe(String(full.length));
    expect(head.body).toBeNull();
    const firstCall = env.ASSETS.fetch.mock.calls[0]?.[0];
    expect(firstCall?.method).toBe("GET");
    expect(firstCall?.headers.has("range")).toBe(false);
    const invalid = await worker.fetch(
      request("", { headers: { Range: `bytes=${full.length}-` } }),
      env,
    );
    expect(invalid.status).toBe(416);
    expect(invalid.headers.get("content-range")).toBe(`bytes */${full.length}`);
    const stale = await worker.fetch(
      request("", { headers: { ...headers, "If-Range": '"static"' } }),
      env,
    );
    expect(stale.status).toBe(200);
    expect(await stale.arrayBuffer()).toEqual(full.buffer);
  });

  it.each([400, 404, 503] as const)(
    "keeps the app and an honest head for status %s",
    async (httpStatus) => {
      vi.mocked(readProteinPreview).mockResolvedValue({ status: "unavailable", httpStatus });
      const response = await worker.fetch(
        request("", { headers: { Range: "bytes=0-8" } }),
        shell(),
      );
      expect(response.status).toBe(httpStatus);
      const html = await response.text();
      expect(html).toContain("<title>Protein record unavailable · GenomeCanvas</title>");
      expect(html).toContain('<div id="root">');
      expect(html).not.toMatch(/og:|twitter:|rel="canonical"/);
    },
  );

  it("rejects writes before reading the shell or evidence", async () => {
    const env = shell();
    const response = await worker.fetch(request("", { method: "POST" }), env);
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    expect(readProteinPreview).not.toHaveBeenCalled();
  });
});
