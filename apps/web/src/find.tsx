import { type AtlasMap, createProteinSearch, type ReleaseDetails } from "@genomecanvas/query";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatCount, shortName } from "./format.js";
import { KindMark } from "./kind-mark.js";
import { usePhone } from "./use-media.js";
import { type OtherNamesState, useOtherNames } from "./use-other-names.js";

interface FindProps {
  readonly details: ReleaseDetails | null;
  /** The edition being searched, whose other names are read when the reader comes to search. */
  readonly edition: Pick<AtlasMap, "folder" | "manifest"> | null;
  readonly categoryLabels: readonly string[];
  /** Called with the chosen protein's row. */
  readonly onChoose: (row: number) => void;
}

const LIMIT = 8;

/** KNG1 is cut to give bradykinin and CAD includes several enzymes; neither is called that. */
const FOUND_BY = { protein: "also called", part: "contains" } as const;

const NOTHING_FOUND: Record<OtherNamesState["status"], string> = {
  waiting: "No protein matches.",
  reading: "No gene symbol, accession or full name matches. Looking through other names…",
  failed:
    "No gene symbol, accession or full name matches. The other names proteins go by did not arrive.",
  ready: "No protein matches.",
};

function keepActiveInView(list: HTMLDivElement) {
  const option = list.querySelector('[aria-selected="true"]');
  if (option === null) return;
  const optionBounds = option.getBoundingClientRect();
  const top = list.getBoundingClientRect().top + list.clientTop;
  const bottom = top + list.clientHeight;
  // Scroll the popup only, so keyboard selection does not move the page or map.
  // When the full row cannot fit, keep the symbol and accession at its start visible.
  if (optionBounds.height > list.clientHeight || optionBounds.top < top)
    list.scrollTop += optionBounds.top - top;
  else if (optionBounds.bottom > bottom) list.scrollTop += optionBounds.bottom - bottom;
}

/**
 * Find a protein by gene symbol, accession or any name it goes by: a combobox
 * (WAI-ARIA 1.2) operated with the arrow keys, Enter and Escape, its result
 * count announced. The everyday names are read when the field first gets the
 * focus; until they arrive, and if they never do, the rest of search works.
 * Disabled, with no placeholder that looks like data, until the names arrive.
 */
export function Find({ details, edition, categoryLabels, onChoose }: FindProps) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const find = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !(
          event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches("input, textarea, select"))
        )
      ) {
        if (!field.current || field.current.disabled) return;
        event.preventDefault();
        field.current.focus();
        field.current.select();
      }
    };
    document.addEventListener("keydown", find);
    return () => document.removeEventListener("keydown", find);
  }, []);
  const listId = `${id}-results`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  // The protein the reader moved to, or null while they are on the first result. Kept as a
  // protein, not a place in the list: the list changes when the other names arrive.
  const [chosen, setChosen] = useState<number | null>(null);
  const phone = usePhone();
  const otherNames = useOtherNames(edition);
  const names = otherNames.state.status === "ready" ? otherNames.state.names : null;
  const search = useMemo(
    () => (details === null ? null : createProteinSearch(details.proteins, names)),
    [details, names],
  );
  const result = useMemo(
    () => (search === null ? { rows: [], foundBy: [], total: 0 } : search.find(query, LIMIT)),
    [search, query],
  );
  const active = chosen === null ? 0 : Math.max(0, result.rows.indexOf(chosen));
  const showing = open && query.trim() !== "";
  const hasOptions = showing && result.rows.length > 0;

  useLayoutEffect(() => {
    const box = popup.current;
    if (!hasOptions || box === null) return;
    const viewport = window.visualViewport;
    const fitPopup = () => {
      // A phone keyboard can shrink the visual viewport without resizing the page.
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      box.style.setProperty(
        "--search-visible-space",
        `${bottom - box.getBoundingClientRect().top}px`,
      );
      if (list.current !== null) keepActiveInView(list.current);
    };
    fitPopup();
    const resizeTarget = viewport ?? window;
    resizeTarget.addEventListener("resize", fitPopup);
    viewport?.addEventListener("scroll", fitPopup);
    return () => {
      resizeTarget.removeEventListener("resize", fitPopup);
      viewport?.removeEventListener("scroll", fitPopup);
    };
  }, [hasOptions]);

  useLayoutEffect(() => {
    if (list.current !== null) keepActiveInView(list.current);
  });

  const moveTo = (index: number) => {
    setChosen(result.rows[Math.min(Math.max(index, 0), result.rows.length - 1)] ?? null);
  };

  const choose = (row: number) => {
    onChoose(row);
    setQuery("");
    setOpen(false);
  };

  const announcement = !showing
    ? ""
    : result.total === 0
      ? NOTHING_FOUND[otherNames.state.status]
      : result.total > result.rows.length
        ? `${formatCount(result.total)} proteins match; the first ${result.rows.length} are listed.`
        : `${formatCount(result.total)} ${result.total === 1 ? "protein matches" : "proteins match"}.`;

  return (
    <div className="protein-search">
      <span className="search-glyph" aria-hidden="true" />
      <label htmlFor={`${id}-input`} className="sr-only">
        Find a protein
      </label>
      <input
        id={`${id}-input`}
        ref={field}
        type="search"
        role="combobox"
        aria-expanded={hasOptions}
        aria-controls={hasOptions ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={hasOptions ? `${listId}-${active}` : undefined}
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        spellCheck={false}
        disabled={details === null}
        value={query}
        placeholder={
          details === null
            ? "Waiting for names…"
            : phone
              ? "Find a protein"
              : "Find a gene, protein or accession"
        }
        className="search-input"
        onChange={(event) => {
          setQuery(event.target.value);
          setChosen(null);
          setOpen(true);
        }}
        onFocus={() => {
          otherNames.request();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            moveTo(active + 1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            moveTo(active - 1);
          } else if (event.key === "Enter") {
            const row = result.rows[active];
            if (showing && row !== undefined) {
              event.preventDefault();
              choose(row);
            }
          } else if (event.key === "Escape" && showing) {
            event.preventDefault();
            setOpen(false);
          }
        }}
      />
      <kbd className="search-shortcut">/</kbd>
      <p id={`${id}-hint`} className="sr-only">
        {details === null
          ? "Available once the protein names have arrived."
          : "Type, then use the up and down arrows to pick a protein and Enter to go to it."}
      </p>
      <p aria-live="polite" className="sr-only" data-testid="find-announcement">
        {announcement}
      </p>
      {showing && result.rows.length === 0 ? (
        <p className="search-empty">{NOTHING_FOUND[otherNames.state.status]}</p>
      ) : null}
      {hasOptions ? (
        <div ref={popup} className="search-popup">
          {result.total > result.rows.length ? (
            // Spoken by the announcement above.
            <p aria-hidden="true" className="search-count" data-testid="find-count">
              First {result.rows.length} of {formatCount(result.total)} matching proteins
            </p>
          ) : null}
          <div
            id={listId}
            ref={list}
            role="listbox"
            aria-label="Matching proteins"
            className="search-results"
          >
            {result.rows.map((row, i) => {
              const p = details?.proteins[row];
              const foundBy = result.foundBy[i] ?? null;
              if (p === undefined) return null;
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input handles the keys for its options (aria-activedescendant)
                <div
                  key={p.accession}
                  tabIndex={-1}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className="search-result"
                  // Keep focus in the input, so a click chooses before the list closes on blur.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(row)}
                >
                  <span className="search-identity">
                    <span className="font-semibold">{shortName(p)}</span>
                    {p.geneSymbol !== null ? (
                      <span className="search-accession">{p.accession}</span>
                    ) : null}
                    {i === active ? (
                      <span aria-hidden="true" className="search-enter">
                        Enter
                      </span>
                    ) : null}
                  </span>
                  {p.name !== null ? <span className="block">{p.name}</span> : null}
                  {foundBy !== null ? (
                    <span className="search-also">
                      <span>
                        {FOUND_BY[foundBy.of]} <strong>{foundBy.name}</strong>
                      </span>{" "}
                      <KindMark kind="curated" by={foundBy.sources.join(", ")} />
                    </span>
                  ) : null}
                  <span className="block text-muted text-xs">
                    {categoryLabels[p.category] ?? ""}
                    {p.group === null ? " · not on the map" : ""}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
