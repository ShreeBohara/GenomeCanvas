import { archivedManifestName } from "@genomecanvas/protocol";
import { type AtlasMap, loadCuratedRecord, type ReleaseDetails } from "@genomecanvas/query";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { formatCount, shortName } from "./format.js";
import { compareLengths } from "./protein-length.js";
import "./protein-page-reading.css";
import { type AnnotationRead, ProteinAnnotations } from "./protein-annotations.js";

const Structure = lazy(async () => {
  try {
    const module = await import("./protein-structure.js");
    return { default: module.ProteinStructure };
  } catch {
    return {
      default: () => <p className="pr-caption">The predicted structure could not be loaded.</p>,
    };
  }
});

interface ReadingProps {
  map: AtlasMap;
  details: ReleaseDetails;
  row: number;
  mapHref: string;
  editionHref: string;
}

function LengthComparison({
  details,
  length,
  sample,
}: {
  details: ReleaseDetails;
  length: number;
  sample: boolean;
}) {
  const counts = compareLengths(details.proteins, length);
  const groups = [
    { label: "Shorter", count: counts.shorter },
    { label: "Same length", count: counts.equal },
    { label: "Longer", count: counts.longer },
  ];
  return (
    <section className="pr-length" aria-labelledby="pr-length-title">
      <p className="pr-kicker">Curated sequence</p>
      <h2 id="pr-length-title">Sequence length</h2>
      <p className="pr-length-value">
        <strong>{formatCount(length)}</strong> amino acids
      </p>
      <p className="pr-caption">
        GenomeCanvas calculated these counts from all {formatCount(counts.total)} curated canonical
        sequence lengths in this {sample ? "sample" : "full atlas edition"}. The same-length count
        includes this protein.
      </p>
      <dl className="pr-chart">
        {groups.map(({ label, count }) => (
          <div key={label} className="pr-chart-row">
            <dt>{label}</dt>
            <dd>
              <span className="pr-track" aria-hidden="true">
                <i style={{ width: `${(100 * count) / counts.total}%` }} />
              </span>
              <span>{formatCount(count)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function EvidenceFile({
  label,
  href,
  name,
  sha256,
}: {
  label: string;
  href: string | undefined;
  name: string;
  sha256: string;
}) {
  return (
    <li className="pr-file">
      <a href={href} target="_blank" rel="noreferrer">
        {label}
      </a>
      <div>
        <code>{name}</code>
        <small>
          SHA-256 <code>{sha256}</code>
        </small>
      </div>
    </li>
  );
}

function EditionEvidence({ map, row, placed }: { map: AtlasMap; row: number; placed: boolean }) {
  const { manifest, folder } = map;
  const { snapshot } = manifest;
  const [verifiedCopy, setVerifiedCopy] = useState<{ blob: Blob; href: string }>();
  useEffect(() => {
    if (!snapshot) return;
    const href = URL.createObjectURL(snapshot);
    setVerifiedCopy({ blob: snapshot, href });
    return () => URL.revokeObjectURL(href);
  }, [snapshot]);
  const immutableName = archivedManifestName(manifest.sha256);
  const manifestHref = snapshot
    ? verifiedCopy?.blob === snapshot
      ? verifiedCopy.href
      : undefined
    : new URL(immutableName, folder).href;
  const index = manifest.files.proteins;
  const positions = placed ? manifest.files.points : manifest.files.unplaced;
  return (
    <section className="pr-evidence" aria-labelledby="pr-evidence-title">
      <div className="pr-evidence-intro">
        <h2 id="pr-evidence-title">Evidence and sources</h2>
        <p className="pr-caption">
          The protein index supplies the identity, sequence length and comparison.
          {placed
            ? " The map positions file supplies the coordinates."
            : " The unplaced list records the reason for the missing position."}
        </p>
        {manifest.sample && <p className="pr-caption">{manifest.sampleNotice}</p>}
        <p className="pr-row-id">
          Zero-based protein row <strong>{formatCount(row)}</strong>
        </p>
      </div>
      <div>
        <ul className="pr-files">
          <EvidenceFile
            label="Protein index"
            href={new URL(index.path, folder).href}
            name={index.path}
            sha256={index.sha256}
          />
          <EvidenceFile
            label={placed ? "Map positions" : "Unplaced proteins"}
            href={new URL(positions.path, folder).href}
            name={positions.path}
            sha256={positions.sha256}
          />
          <EvidenceFile
            label="Release manifest"
            href={manifestHref}
            name={snapshot ? manifest.fileName : immutableName}
            sha256={manifest.sha256}
          />
        </ul>
        <ul className="pr-sources" aria-label="Source credits">
          {manifest.sources.map((source) => (
            <li key={source.id}>
              <p>
                <strong>{source.name}</strong> · {source.version}
              </p>
              <p>
                {source.attribution}{" "}
                <a href={source.licenceUrl} rel="noreferrer" target="_blank">
                  {source.licence}
                </a>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ProteinPageReading({ map, details, row, mapHref, editionHref }: ReadingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const protein = details.proteins[row];
  const [annotations, setAnnotations] = useState<AnnotationRead>(null);
  useEffect(() => {
    if (!protein) return;
    const controller = new AbortController();
    void loadCuratedRecord(map.folder, map.manifest, row, protein.accession, {
      signal: controller.signal,
    }).then(
      (value) => {
        if (!controller.signal.aborted) setAnnotations(value ?? "historic");
      },
      () => {
        if (!controller.signal.aborted) setAnnotations("failed");
      },
    );
    return () => controller.abort();
  }, [map, row, protein]);
  if (!protein) return null;
  const { manifest } = map;
  const unplaced = details.unplacedByRow.get(row);
  const source = manifest.sources.find((item) => item.id === "uniprot");
  return (
    <main className="pr-page">
      <header className="pr-masthead">
        <div className="pr-container">
          <span className="wordmark">
            <span className="brand-mark" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            GenomeCanvas
          </span>
          <a className="pr-atlas-link" href={mapHref}>
            <span aria-hidden="true">←</span> Find in current atlas
          </a>
        </div>
      </header>
      <article className="pr-container">
        <header className="pr-identity">
          <div className="pr-edition">
            <p>
              Human proteome <span aria-hidden="true">/</span> Protein record
            </p>
            <p>
              {manifest.sample ? "Sample atlas" : "Full atlas"} · {formatCount(manifest.rowCount)}{" "}
              proteins{" "}
              <a className="pr-edition-link" href={editionHref}>
                Link to this edition
              </a>
            </p>
          </div>
          <p className="pr-kicker">Curated by UniProt</p>
          <h1 ref={heading} tabIndex={-1}>
            {protein.name ?? shortName(protein)}
          </h1>
          {protein.name === null && <p className="pr-caption">No recommended name recorded.</p>}
          <dl className="pr-identifiers">
            <div>
              <dt>Gene symbol</dt>
              <dd>{protein.geneSymbol ?? "No gene symbol recorded"}</dd>
            </div>
            <div>
              <dt>UniProt accession</dt>
              <dd>{protein.accession}</dd>
            </div>
            {source && (
              <div>
                <dt>UniProt release</dt>
                <dd>{source.version}</dd>
              </div>
            )}
          </dl>
          <a
            className="pr-current"
            href={`https://www.uniprot.org/uniprotkb/${protein.accession}/entry`}
            target="_blank"
            rel="noreferrer"
          >
            Current UniProt entry <span aria-hidden="true">↗</span>
          </a>
        </header>
        <ProteinAnnotations read={annotations} release={source?.version} />
        <Suspense
          fallback={
            <p className="pr-caption" role="status">
              Reading the structure evidence…
            </p>
          }
        >
          <Structure
            map={map}
            protein={protein}
            row={row}
            annotations={typeof annotations === "object" ? annotations : null}
          />
        </Suspense>
        <div className="pr-observations">
          <LengthComparison details={details} length={protein.length} sample={manifest.sample} />
          <section className="pr-position" aria-labelledby="pr-map-title">
            <p className="pr-kicker">Predicted position</p>
            <h2 id="pr-map-title">Map position</h2>
            {unplaced ? (
              <>
                <p className="pr-position-status">Not on the map</p>
                <p className="pr-caption">{unplaced.reason}</p>
              </>
            ) : (
              <>
                <dl className="pr-coordinates">
                  <div>
                    <dt>x</dt>
                    <dd>{map.points.x[row]?.toFixed(3)}</dd>
                  </div>
                  <div>
                    <dt>y</dt>
                    <dd>{map.points.y[row]?.toFixed(3)}</dd>
                  </div>
                </dl>
                <p className="pr-caption">
                  These coordinates are rounded. Nearby points have similar protein sequence
                  embeddings. Distances between far-apart groups have no biological interpretation.
                </p>
                <p className="pr-method">
                  <strong>Layout method</strong> {manifest.map.method}
                </p>
              </>
            )}
          </section>
        </div>
        <EditionEvidence map={map} row={row} placed={!unplaced} />
      </article>
    </main>
  );
}
