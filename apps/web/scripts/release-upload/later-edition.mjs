// Build a byte-distinct comparison edition without changing any biological data.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [source, output] = process.argv.slice(2);
if (!source || !output) throw new Error("usage: later-edition.mjs <original folder> <new folder>");
await mkdir(output);
const manifest = JSON.parse(await readFile(join(source, "manifest.json"), "utf8"));
const gap = manifest.files.unplaced;
const originalName = gap.path;
const updated = Buffer.concat([await readFile(join(source, originalName)), Buffer.from("\n")]);
const digest = createHash("sha256").update(updated).digest("hex");
Object.assign(gap, {
  bytes: updated.length,
  sha256: digest,
  path: `unplaced.${digest.slice(0, 16)}.json`,
});
for (const name of await readdir(source)) {
  if (name !== "manifest.json" && name !== originalName) {
    await writeFile(join(output, name), await readFile(join(source, name)));
  }
}
await writeFile(join(output, gap.path), updated);
await writeFile(join(output, "manifest.json"), `${JSON.stringify(manifest)}\n`);
