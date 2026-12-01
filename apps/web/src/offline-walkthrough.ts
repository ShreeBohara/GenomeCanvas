import type { AtlasMap, ReleaseDetails } from "@genomecanvas/query";
import { formatCount } from "./format.js";
import styles from "./offline-walkthrough.css?raw";
import { resolveTrail, type StepEvidence, TRAIL_QUESTION, TRAIL_STEPS } from "./trail.js";

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function section(map: AtlasMap, evidence: StepEvidence): string {
  const { step, protein, reason, row } = evidence;
  const authored = TRAIL_STEPS[step];
  const position =
    reason === null
      ? `x ${map.points.x[row]?.toFixed(3)}, y ${map.points.y[row]?.toFixed(3)} (rounded).`
      : `<q>${escapeText(reason)}</q>`;
  return `<section id="${step}" aria-labelledby="${step}-heading">
  <h2 id="${step}-heading">${authored.heading}</h2>
  <p>${authored.claim}</p>
  <dl>
    <dt>Curated sequence</dt><dd>${escapeText(protein.name ?? "")} · ${escapeText(protein.geneSymbol ?? "")} · ${escapeText(protein.accession)}<br><strong>${formatCount(protein.length)} amino acids</strong></dd>
    <dt>Predicted position</dt><dd>${position}</dd>
  </dl>
  <p class="footnote">Protein index, zero-based row ${formatCount(row)}. ${step === "p53" ? "The map positions file supplies coordinates at this row." : "The unplaced proteins list cites this row and gives the reason quoted above."} <a href="#sources">Source files</a></p>
  <p class="footnote"><a href="https://www.uniprot.org/uniprotkb/${encodeURIComponent(protein.accession)}/entry">Current UniProt record · ${escapeText(protein.accession)} (online)</a></p>
</section>`;
}

/** Only the reviewed rows and edition travel. A server address or retrieval date would vary across copies. */
export function offlineWalkthrough(map: AtlasMap, details: ReleaseDetails | null) {
  const { manifest } = map;
  const release = manifest.sha256;
  const p53 = resolveTrail({ kind: "requested", release, step: "p53" }, map, details);
  const titin = resolveTrail({ kind: "requested", release, step: "titin" }, map, details);
  if (p53.kind !== "ready" || titin.kind !== "ready") return null;
  const source = p53.evidence.source;
  const files = [
    ["Protein index", manifest.files.proteins],
    ["Map positions", manifest.files.points],
    ["Unplaced proteins", manifest.files.unplaced],
  ] as const;
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>p53 and titin · GenomeCanvas</title>
<style>${styles}</style></head><body><main>
<header><p class="kicker">GenomeCanvas · ${manifest.sample ? "Sample atlas" : "Full atlas"}</p>
<h1>${TRAIL_QUESTION}</h1>
<nav aria-label="In this walkthrough"><a href="#p53">p53</a><a href="#titin">Titin</a><a href="#sources">Evidence and sources</a></nav></header>
${section(map, p53.evidence)}
${section(map, titin.evidence)}
<footer id="sources"><h2>Evidence and sources</h2>
<p>These excerpts come from the cited edition of the atlas. The file identifiers below refer to the complete source files.</p>
<p>${escapeText(source.name)}, release ${escapeText(source.version)}.</p>
<p class="footnote">${escapeText(source.attribution)}<br>${escapeText(source.licence)} · ${escapeText(source.licenceUrl)}</p>
<h3>Atlas files and SHA-256 digests</h3>
<ul class="footnote"><li>Release manifest · ${escapeText(manifest.release)}<br><code>${escapeText(release)}</code></li>
${files.map(([label, file]) => `<li>${label} · <code>${escapeText(file.path)}</code><br><code>${escapeText(file.sha256)}</code></li>`).join("\n")}
</ul></footer></main></body></html>
`;
  return { name: `genomecanvas-p53-titin-${manifest.release}-${release}.html`, html };
}
