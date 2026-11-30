import type { AtlasMap, ReleaseDetails } from "@genomecanvas/query";
import { useId, useState } from "react";
import { SameGene } from "./focused.js";
import { formatCount, shortName } from "./format.js";

interface UnplacedListProps {
  readonly map: AtlasMap;
  readonly details: ReleaseDetails | null;
  readonly onFocusAccession: (accession: string) => void;
}

/**
 * The proteins without a position: their number from the first stage, the list
 * with each reason once the names arrive. Rendered only when opened, so the
 * page does not carry a hundred entries nobody asked for.
 */
export function UnplacedList({ map, details, onFocusAccession }: UnplacedListProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const missing = map.manifest.rowCount - map.manifest.placedCount;
  if (missing === 0) return null;
  return (
    <section data-testid="unplaced">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className="w-full rounded-sm border border-line px-2 py-1.5 text-left text-sm hover:bg-canvas"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="font-semibold">
          {formatCount(missing)} {missing === 1 ? "protein is" : "proteins are"} not on the map
        </span>
        <span className="block text-muted text-xs">
          They have no embedding, so they have no place. {open ? "Hide the list." : "Show why."}
        </span>
      </button>
      <div id={id} hidden={!open}>
        {open && details !== null ? (
          <ul className="mt-1 space-y-2 text-sm">
            {details.unplaced.map((u) => {
              const p = details.proteins[u.row];
              return (
                <li key={u.accession} className="border-line border-b pb-2 last:border-b-0">
                  <button
                    type="button"
                    className="text-left"
                    onClick={() => onFocusAccession(u.accession)}
                  >
                    <span className="font-mono font-semibold underline">
                      {p ? shortName(p) : u.accession}
                    </span>{" "}
                    <span className="font-mono text-muted text-xs">{u.accession}</span>
                    {p?.name ? <span className="block">{p.name}</span> : null}
                  </button>
                  <p className="text-muted text-xs">{u.reason}</p>
                  <SameGene
                    details={details}
                    accessions={u.sameGenePlaced}
                    onFocusAccession={onFocusAccession}
                  />
                </li>
              );
            })}
          </ul>
        ) : null}
        {open && details === null ? (
          <p className="mt-1 text-muted text-xs">The list arrives with the protein names.</p>
        ) : null}
      </div>
    </section>
  );
}
