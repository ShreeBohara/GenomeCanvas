import { createProteinSearch, type ReleaseDetails } from "@genomecanvas/query";
import { useId, useMemo, useState } from "react";
import { formatCount, shortName } from "./format.js";

interface FindProps {
  readonly details: ReleaseDetails | null;
  readonly categoryLabels: readonly string[];
  /** Called with the chosen protein's row. */
  readonly onChoose: (row: number) => void;
}

const LIMIT = 8;

/**
 * Find a protein by gene symbol, accession or name: a combobox (WAI-ARIA 1.2)
 * operated with the arrow keys, Enter and Escape, its result count announced.
 * Disabled, with no placeholder that looks like data, until the names arrive.
 */
export function Find({ details, categoryLabels, onChoose }: FindProps) {
  const id = useId();
  const listId = `${id}-results`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const search = useMemo(
    () => (details === null ? null : createProteinSearch(details.proteins)),
    [details],
  );
  const result = useMemo(
    () => (search === null ? { rows: [], total: 0 } : search.find(query, LIMIT)),
    [search, query],
  );
  const showing = open && query.trim() !== "";

  const choose = (row: number) => {
    onChoose(row);
    setOpen(false);
  };

  const announcement = !showing
    ? ""
    : result.total === 0
      ? "No protein matches."
      : result.total > result.rows.length
        ? `${formatCount(result.total)} proteins match; the first ${result.rows.length} are listed.`
        : `${formatCount(result.total)} ${result.total === 1 ? "protein matches" : "proteins match"}.`;

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="font-semibold text-sm">
        Find a protein
      </label>
      <input
        id={`${id}-input`}
        type="search"
        role="combobox"
        aria-expanded={showing && result.rows.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showing && result.rows.length > 0 ? `${listId}-${active}` : undefined
        }
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        spellCheck={false}
        disabled={details === null}
        value={query}
        placeholder={details === null ? "" : "Gene, protein name or UniProt accession"}
        className="mt-1 w-full rounded-sm border border-line bg-canvas px-2 py-1.5 text-sm disabled:opacity-60"
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, Math.max(0, result.rows.length - 1)));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (event.key === "Enter") {
            const row = result.rows[active];
            if (showing && row !== undefined) {
              event.preventDefault();
              choose(row);
            }
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      <p id={`${id}-hint`} className="sr-only">
        {details === null
          ? "Available once the protein names have arrived."
          : "Type, then use the up and down arrows to pick a protein and Enter to go to it."}
      </p>
      <p aria-live="polite" className="sr-only" data-testid="find-announcement">
        {announcement}
      </p>
      {showing && result.rows.length > 0 ? (
        <div
          id={listId}
          role="listbox"
          aria-label="Matching proteins"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-sm border border-line bg-surface shadow-md"
        >
          {result.rows.map((row, i) => {
            const p = details?.proteins[row];
            if (p === undefined) return null;
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input handles the keys for its options (aria-activedescendant)
              <div
                key={p.accession}
                tabIndex={-1}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`cursor-pointer px-2 py-1.5 text-sm ${i === active ? "bg-canvas" : ""}`}
                // Keep focus in the input, so a click chooses before the list closes on blur.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(row)}
                onMouseEnter={() => setActive(i)}
              >
                <span className="font-mono font-semibold">{shortName(p)}</span>{" "}
                <span className="text-muted">{p.name ?? ""}</span>
                <span className="block font-mono text-muted text-xs">
                  {p.accession} · {categoryLabels[p.category] ?? ""}
                  {p.group === null ? " · not on the map" : ""}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
