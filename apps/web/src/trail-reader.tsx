import type { AtlasMap } from "@genomecanvas/query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { formatCount } from "./format.js";
import { type StepEvidence, trailSearch } from "./trail.js";

export function TrailReader({
  map,
  evidence,
  citation,
  leave,
}: {
  map: AtlasMap;
  evidence: StepEvidence;
  citation: AtlasMap["manifest"];
  leave: () => void;
}) {
  const { step, protein, source } = evidence;
  const first = step === "p53";
  const navigate = useNavigate({ from: "/" });
  const heading = useRef<HTMLHeadingElement>(null);
  const permalink = useRef<HTMLAnchorElement>(null);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    heading.current?.closest("aside")?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  const edition = map.manifest.sample ? "Sample atlas" : "Full atlas";
  const [snapshotUrl, setSnapshotUrl] = useState<string>();
  useEffect(() => {
    if (!citation.snapshot) return;
    const href = URL.createObjectURL(citation.snapshot);
    setSnapshotUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [citation.snapshot]);
  const fileHref = citation.snapshot ? snapshotUrl : new URL(citation.fileName, map.folder).href;
  const files = map.manifest.files;
  const positionFile = first ? files.points : files.unplaced;
  async function copyStep() {
    try {
      if (!permalink.current) return;
      await navigator.clipboard.writeText(permalink.current.href);
      setFeedback("Step link copied.");
    } catch {
      setFeedback("Use Open step link to open or copy this address.");
      permalink.current?.focus();
    }
  }
  return (
    <section className="trail-reader" aria-label="p53 and titin walkthrough">
      <p className="mini-title">Linked edition · {edition}</p>
      <p className="trail-question">Why is p53 on the map while titin is missing?</p>
      <div className="trail-progress" aria-hidden="true">
        <span className={first ? "current" : ""}>p53</span>
        <span className={first ? "" : "current"}>Titin</span>
      </div>
      <h2 className="rail-title" ref={heading} tabIndex={-1}>
        {first ? "Why p53 has a position" : "Why titin has no position"}
      </h2>
      <p className="trail-claim">
        {first
          ? "UniProt supplies a numerical summary of the p53 sequence, called a ProtT5 embedding. The atlas places p53 near proteins with similar summaries. A shared function or an exact sequence match needs separate evidence."
          : "Titin’s sequence exceeds the length covered by UniProt’s ProtT5 embeddings in this release. The atlas still includes its reviewed protein record."}
      </p>
      <TrailFacts evidence={evidence} />
      <details className="note trail-sources">
        <summary>Evidence and sources</summary>
        <p>
          {edition} · {source.name}, release {source.version}
          <br />
          Atlas edition <code>{map.manifest.sha256.slice(0, 12)}</code>
        </p>
        <p>
          The protein index gives the name and length of {protein.accession} at zero-based row{" "}
          {formatCount(evidence.row)}.{" "}
          {first
            ? `Its predicted map coordinates are x ${map.points.x[evidence.row]?.toFixed(3)}, y ${map.points.y[evidence.row]?.toFixed(3)}.`
            : "Its entry in the unplaced list gives the reason quoted here."}
        </p>
        <p>
          Current protein record ·{" "}
          <a
            target="_blank"
            rel="noreferrer"
            href={`https://www.uniprot.org/uniprotkb/${protein.accession}/entry`}
          >
            UniProt {protein.accession}
          </a>
        </p>
        <p>Files from this atlas release</p>
        <ul>
          <li>
            <a
              target="_blank"
              rel="noreferrer"
              href={new URL(files.proteins.path, map.folder).href}
            >
              Protein index
            </a>
          </li>
          <li>
            <a target="_blank" rel="noreferrer" href={new URL(positionFile.path, map.folder).href}>
              {first ? "Map positions" : "Unplaced proteins"}
            </a>
          </li>
          <li>
            <a target="_blank" rel="noreferrer" href={fileHref}>
              Release manifest
            </a>
          </li>
        </ul>
      </details>
      <div className="trail-navigation">
        <button
          type="button"
          disabled={first}
          onClick={() => void navigate({ search: trailSearch("p53", map.manifest.sha256) })}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={!first}
          onClick={() => void navigate({ search: trailSearch("titin", map.manifest.sha256) })}
        >
          Next
        </button>
      </div>
      <div className="trail-share">
        <button type="button" onClick={() => void copyStep()}>
          Copy step link
        </button>
        <Link
          to="/"
          search={trailSearch(step, map.manifest.sha256)}
          ref={permalink}
          target="_blank"
          rel="noreferrer"
        >
          Open step link
        </Link>
      </div>
      <p role="status" className="trail-feedback">
        {feedback}
      </p>
      <button type="button" className="trail-exit" onClick={leave}>
        Return to atlas · current edition
      </button>
    </section>
  );
}

export function TrailFacts({ evidence }: { evidence: StepEvidence }) {
  const { protein, reason } = evidence;
  return (
    <dl className="trail-facts">
      <div>
        <dt className="evidence-tag curated">Curated sequence</dt>
        <dd>
          {protein.name} · {protein.geneSymbol}
          <br />
          <strong>{formatCount(protein.length)} amino acids</strong>
        </dd>
      </div>
      <div>
        <dt className="evidence-tag predicted">Predicted position</dt>
        <dd>{reason ?? "The release records a position for p53 on both map axes."}</dd>
      </div>
    </dl>
  );
}
