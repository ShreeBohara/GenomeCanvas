import type { CuratedRecord } from "@genomecanvas/query";
import { memo, type ReactNode, useState } from "react";
import { formatCount } from "./format.js";
import "./protein-annotations.css";
import { type SequenceFeature as Feature, featurePositions } from "./protein-feature.js";
import type { ProteinModelReading } from "./use-protein-model.js";

export type AnnotationRead = CuratedRecord | "historic" | "failed" | null;
type Evidence = CuratedRecord["comments"][number]["evidence"];
type FeatureLocator = ProteinModelReading["locator"];

function Disclosure({
  label,
  children,
  sourceHref,
}: {
  label: string;
  children: () => ReactNode;
  sourceHref?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{label}</summary>
      {open && (
        <>
          {children()}
          {sourceHref && (
            <a className="an-origin" href={sourceHref}>
              Archived UniProt entry ↗
            </a>
          )}
        </>
      )}
    </details>
  );
}
function Citations({ items }: { items: Evidence }) {
  if (!items.length)
    return <small className="an-muted">UniProt lists no evidence code for this annotation.</small>;
  return (
    <Disclosure label={`Cited evidence (${formatCount(items.length)})`}>
      {() => (
        <ul className="an-references">
          {items.map(({ code, label, source }) => (
            <li key={`${code}:${source}`}>
              <a
                href={`https://www.ebi.ac.uk/ols4/ontologies/eco/classes/http%253A%252F%252Fpurl.obolibrary.org%252Fobo%252F${code.replace(":", "_")}`}
              >
                {code}
              </a>{" "}
              · {label}
              {source?.startsWith("PubMed:") ? (
                <>
                  {" "}
                  ·{" "}
                  <a
                    href={`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(source.slice(7))}/`}
                  >
                    {source}
                  </a>
                </>
              ) : (
                source && <> · {source}</>
              )}
            </li>
          ))}
        </ul>
      )}
    </Disclosure>
  );
}

function Features({
  features,
  locator,
}: {
  features: CuratedRecord["features"];
  locator: FeatureLocator;
}) {
  const groups = new Map<string, Feature[]>();
  for (const row of features) {
    const group = groups.get(row.type);
    if (group) group.push(row);
    else groups.set(row.type, [row]);
  }
  return (
    <>
      {Array.from(groups, ([type, rows]) => (
        <Disclosure key={type} label={`${type} (${formatCount(rows.length)})`}>
          {() => (
            <ul className="an-list">
              {rows.map((f) => {
                const fragment = locator.featureFragment(f);
                return (
                  <li key={f.ordinal}>
                    <strong>{featurePositions(f)}</strong> · {f.sequence ?? "Canonical sequence"}
                    {f.id && <> · {f.id}</>}
                    {f.description && <p>{f.description}</p>}
                    {f.original && <p>Original residues · {f.original}</p>}
                    {!!f.variation.length && <p>Alternative residues · {f.variation.join(", ")}</p>}
                    {(f.ligand || f.ligandId || f.ligandNote || f.ligandLabel) && (
                      <p>
                        Ligand ·{" "}
                        {[f.ligand, f.ligandId, f.ligandLabel, f.ligandNote]
                          .filter(Boolean)
                          .join(" · ")}{" "}
                      </p>
                    )}
                    {(f.ligandPart || f.ligandPartId) && (
                      <p>
                        Ligand part · {[f.ligandPart, f.ligandPartId].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {fragment !== undefined && (
                      <button
                        className="an-locate"
                        aria-label={`Show on predicted structure: ${f.type}, ${featurePositions(f)}`}
                        type="button"
                        onClick={() => locator.locateFeature(f)}
                      >
                        Show on predicted structure
                      </button>
                    )}
                    <Citations items={f.evidence} />
                  </li>
                );
              })}
            </ul>
          )}
        </Disclosure>
      ))}
    </>
  );
}

function Comments({ rows }: { rows: CuratedRecord["comments"] }) {
  return (
    <>
      {rows.map((r) => (
        <div className="an-statement" key={`${r.ordinal}-${r.textIndex}`}>
          {r.molecule && <strong>{r.molecule}</strong>}
          <p className="an-prose">{r.text}</p>
          <Citations items={r.evidence} />
        </div>
      ))}
    </>
  );
}
function gap(subject: string) {
  return (
    <p className="pr-caption">UniProt recorded no {subject} for this protein in this edition.</p>
  );
}
export const ProteinAnnotations = memo(function ProteinAnnotations({
  read,
  release,
  locator,
}: {
  locator: FeatureLocator;
  read: AnnotationRead;
  release: string | undefined;
}) {
  const record = typeof read === "object" ? read : null;
  const functions = record?.comments.filter((r) => r.type === "function") ?? [];
  const first = functions[0];
  const sentence = first?.text.match(/^.*?[.!?](?=\s+[A-Z]|$)/s)?.[0] ?? first?.text;
  const lead = sentence?.replace(/ \(PubMed:\d+(?:, PubMed:\d+)*\)\.$/, ".");
  const sourceHref = record
    ? `https://rest.uniprot.org/unisave/${record.accession}?format=txt&versions=${record.version}`
    : undefined;
  const locationNotes = record?.comments.filter((r) => r.type === "subcellular location") ?? [];
  return (
    <section className="an-section" aria-labelledby="an-title">
      <div className="an-heading">
        <p className="pr-kicker">Curated by UniProt</p>
        <h2 id="an-title">Function and annotations</h2>
        {record && (
          <a className="an-origin" href={sourceHref}>
            UniProt {release} · Entry version {record.version} ↗
          </a>
        )}
        {record && (
          <p className="an-scope">
            Annotations may cite experiments, sequence similarity or computational predictions.
          </p>
        )}
      </div>
      <div className="an-body">
        {!record ? (
          <p className="pr-caption" role="status">
            {read === "historic"
              ? "This edition predates the detailed UniProt annotations."
              : read === "failed"
                ? "The UniProt annotations could not be verified for this edition."
                : "Reading the UniProt annotations…"}
          </p>
        ) : (
          <>
            {first ? (
              <div className="an-function">
                {first.molecule && <strong>{first.molecule}</strong>}
                <p className="an-prose">{lead}</p>
                {first.text !== lead || functions.length > 1 ? (
                  <Disclosure sourceHref={sourceHref} label="Read complete function and evidence">
                    {() => <Comments rows={functions} />}
                  </Disclosure>
                ) : (
                  <Citations items={first.evidence} />
                )}
              </div>
            ) : (
              gap("function statement")
            )}
            <Disclosure sourceHref={sourceHref} label="Subcellular location">
              {() => (
                <>
                  {!record.locations.length && !locationNotes.length && gap("subcellular location")}
                  {record.locations.map((r) => (
                    <div className="an-statement" key={`${r.ordinal}-${r.group}`}>
                      {r.molecule && <strong>{r.molecule}</strong>}
                      <p>{[...r.locations, ...r.topologies, ...r.orientations].join(" · ")}</p>
                      <Citations items={r.evidence} />
                    </div>
                  ))}
                  <Comments rows={locationNotes} />
                </>
              )}
            </Disclosure>
            <Disclosure sourceHref={sourceHref} label="Disease involvement">
              {() => (
                <>
                  {!record.diseases.length && gap("disease involvement")}
                  {record.diseases.map((d) => (
                    <div className="an-statement" key={d.ordinal}>
                      {d.name && (
                        <h3>
                          {d.name}
                          {d.acronym && <> ({d.acronym})</>}
                        </h3>
                      )}
                      {d.id && (
                        <a href={`https://www.uniprot.org/diseases/${encodeURIComponent(d.id)}`}>
                          {d.id}
                        </a>
                      )}
                      {d.mim && (
                        <>
                          {" "}
                          ·{" "}
                          <a href={`https://omim.org/entry/${encodeURIComponent(d.mim)}`}>
                            MIM {d.mim}
                          </a>
                        </>
                      )}
                      {d.description && <p>{d.description}</p>}
                      <Comments
                        rows={record.comments.filter(
                          (r) => r.type === "disease" && r.ordinal === d.ordinal,
                        )}
                      />
                    </div>
                  ))}
                </>
              )}
            </Disclosure>
            <Disclosure
              sourceHref={sourceHref}
              label={`Keywords (${formatCount(record.keywords.length)})`}
            >
              {() =>
                record.keywords.length ? (
                  <ul className="an-list">
                    {record.keywords.map((k) => (
                      <li key={k.id}>
                        <a href={`https://www.uniprot.org/keywords/${encodeURIComponent(k.id)}`}>
                          {k.name}
                        </a>{" "}
                        · {k.id}
                        <Citations items={k.evidence} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  gap("keywords")
                )
              }
            </Disclosure>
            <Disclosure
              sourceHref={sourceHref}
              label={`Sequence features (${formatCount(record.features.length)})`}
            >
              {() =>
                record.features.length ? (
                  <Features features={record.features} locator={locator} />
                ) : (
                  gap("sequence features")
                )
              }
            </Disclosure>
          </>
        )}
      </div>
    </section>
  );
});
