import type { Rejection } from "@genomecanvas/protocol";
import { type AtlasMap, type ReleaseDetails, rowOfAccession } from "@genomecanvas/query";
import { type ReactNode, useEffect, useRef } from "react";
import { proteinPageHref } from "./atlas-search.js";
import { formatCount, shortName } from "./format.js";
import { rejectionText } from "./messages.js";

interface FocusedProps {
  readonly map: AtlasMap;
  readonly details: ReleaseDetails;
  readonly row: number;
  readonly onFocusAccession: (accession: string) => void;
}

/** What kind of thing a value is, in words (plan section 4.10). Phase 4 gives the kinds a look. */
function Kind({ children }: { children: string }) {
  return <span className="fact-source">{children}</span>;
}

function Fact({ term, children, kind }: { term: string; children: ReactNode; kind: string }) {
  return (
    <div className="protein-fact">
      <dt>{term}</dt>
      <dd>
        {children}
        <Kind>{kind}</Kind>
      </dd>
    </div>
  );
}

const CURATED = "Curated: recorded by UniProt's curators.";

/** The focused protein, every value with its kind. */
export function Focused({ map, details, row, onFocusAccession }: FocusedProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (row >= 0) heading.current?.focus({ preventScroll: true });
  }, [row]);
  const protein = details.proteins[row];
  if (protein === undefined) return null;
  const category = map.manifest.categories[protein.category];
  const group = protein.group === null ? undefined : details.groupByNumber.get(protein.group);
  const unplaced = details.unplacedByRow.get(row);

  return (
    <section aria-labelledby="focused-title" data-testid="focused" className="protein-record">
      <span className="mini-title">Selected protein</span>
      <h2 id="focused-title" ref={heading} tabIndex={-1}>
        {protein.geneSymbol ?? "No gene symbol recorded"}
      </h2>
      <p className="text-sm">{protein.name ?? "No recommended name recorded"}</p>
      <span className="evidence-tag curated" title={CURATED}>
        Curated by UniProt
      </span>
      <p>
        <a className="trail-entry" href={proteinPageHref(protein.accession, map.manifest)}>
          Open protein page <span aria-hidden="true">→</span>
        </a>
      </p>
      <dl className="protein-facts">
        <Fact term="UniProt accession" kind="Curated UniProt entry.">
          <a
            className="font-mono underline"
            href={`https://www.uniprot.org/uniprotkb/${protein.accession}/entry`}
            rel="noreferrer"
            target="_blank"
          >
            {protein.accession}
          </a>
        </Fact>
        <Fact term="Length" kind="Curated: UniProt's canonical sequence.">
          {formatCount(protein.length)} amino acids
        </Fact>
        <Fact
          term="Broad role (colour)"
          kind="GenomeCanvas's own grouping of UniProt's curated keywords; not yet reviewed by a biologist."
        >
          {category?.label}
        </Fact>
        <Fact
          term="UniProt annotation score"
          kind="Curated by UniProt. How much is recorded about this protein, not how reliable it is."
        >
          {protein.annotationScore === null ? "Not recorded" : `${protein.annotationScore} of 5`}
        </Fact>
        {unplaced === undefined ? (
          <>
            <Fact
              term="Place on the map"
              kind="Predicted: computed from a language model's summary of the sequence. Nearness to close neighbours is what it means."
            >
              Placed among proteins with similar sequences.
            </Fact>
            <Fact
              term="Group"
              kind={
                group?.name
                  ? `The group is predicted from the same model. Its name is a curated annotation unusually common in it, chosen by a rule GenomeCanvas proposes${group.name.wording === "reworded" ? `, in GenomeCanvas's shorter wording of “${group.name.term}”` : ""}; it does not describe every member.`
                  : "Predicted from the same model. No annotation passes the naming rule for it, so it has no name rather than a vague one."
              }
            >
              {group?.label ? <>Its group's name: {group.label}</> : "In a group without a name"}
            </Fact>
          </>
        ) : (
          <div className="protein-fact" data-testid="not-on-map">
            <dt className="text-muted text-xs">Place on the map</dt>
            <dd>
              <p className="font-semibold">Not on the map.</p>
              <p>{unplaced.reason}</p>
              <SameGene
                details={details}
                accessions={unplaced.sameGenePlaced}
                onFocusAccession={onFocusAccession}
              />
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/** "This gene's other protein is on the map", as a way to go to it. */
export function SameGene({
  details,
  accessions,
  onFocusAccession,
}: {
  details: ReleaseDetails;
  accessions: readonly string[];
  onFocusAccession: (accession: string) => void;
}) {
  if (accessions.length === 0) return null;
  return (
    <p className="text-sm">
      The same gene's other protein is on the map:{" "}
      {accessions.map((accession, i) => {
        const row = rowOfAccession(details, accession);
        const other = row === undefined ? undefined : details.proteins[row];
        return (
          <span key={accession}>
            {i > 0 ? ", " : ""}
            <button type="button" className="underline" onClick={() => onFocusAccession(accession)}>
              go to {other ? shortName(other) : accession} ({accession})
            </button>
          </span>
        );
      })}
    </p>
  );
}

/** Why the address's protein, or the one just asked for, is not focused. */
export function Refused({ rejection }: { rejection: Rejection }) {
  return (
    <p role="alert" data-testid="refused" className="rounded-sm border border-line p-2 text-sm">
      {rejectionText(rejection)}
    </p>
  );
}
