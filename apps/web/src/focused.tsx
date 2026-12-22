import type { Rejection } from "@genomecanvas/protocol";
import { type ReleaseDetails, rowOfAccession } from "@genomecanvas/query";
import { shortName } from "./format.js";
import { rejectionText } from "./messages.js";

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
    <p role="alert" data-testid="refused" className="map-notice">
      {rejectionText(rejection)}
    </p>
  );
}
