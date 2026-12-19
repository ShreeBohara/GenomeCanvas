// Copies the typeface files GenomeCanvas serves out of their npm packages,
// unchanged. Each package is checked against the integrity the registry
// published and each file against the digest in fonts/sources.json, so a
// changed upstream file stops the copy. The build only reads fonts/; run this
// to audit or refresh the copies. `--record` writes the digests after a
// deliberate version change.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

const fonts = new URL("../fonts/", import.meta.url);
const sourcesUrl = new URL("sources.json", fonts);
const sources = JSON.parse(await readFile(sourcesUrl, "utf8"));
const record = process.argv.includes("--record");

// npm tarballs are plain ustar archives; only regular files are needed.
function untar(archive) {
  const files = new Map();
  let offset = 0;
  while (offset + 512 <= archive.length) {
    const header = archive.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const field = (start, end) => {
      const raw = header.subarray(start, end);
      const nul = raw.indexOf(0);
      return raw.subarray(0, nul === -1 ? raw.length : nul).toString("utf8");
    };
    const size = Number.parseInt(field(124, 136).trim() || "0", 8);
    const prefix = field(345, 500);
    const name = prefix ? `${prefix}/${field(0, 100)}` : field(0, 100);
    const type = field(156, 157);
    const body = offset + 512;
    if (type === "0" || type === "") files.set(name, archive.subarray(body, body + size));
    offset = body + Math.ceil(size / 512) * 512;
  }
  return files;
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

for (const source of sources.packages) {
  const response = await fetch(source.tarball);
  if (!response.ok) throw new Error(`${source.tarball}: HTTP ${response.status}`);
  const tarball = Buffer.from(await response.arrayBuffer());
  const integrity = `sha512-${createHash("sha512").update(tarball).digest("base64")}`;
  if (integrity !== source.integrity)
    throw new Error(`${source.name}@${source.version} does not match the registry's integrity`);
  const files = untar(gunzipSync(tarball));
  for (const file of source.files) {
    const bytes = files.get(`package/${file.from}`);
    if (bytes === undefined)
      throw new Error(`${source.name}@${source.version} has no ${file.from}`);
    const digest = sha256(bytes);
    if (record) file.sha256 = digest;
    else if (digest !== file.sha256)
      throw new Error(`${file.name}: ${digest} is not the recorded ${file.sha256}`);
    await writeFile(new URL(file.name, fonts), bytes);
    console.log(`${file.name}  ${bytes.length} bytes  from ${source.name}@${source.version}`);
  }
}
if (record) await writeFile(sourcesUrl, `${JSON.stringify(sources, null, 2)}\n`);
