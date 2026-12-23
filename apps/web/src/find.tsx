import {
  type AtlasMap,
  type Category,
  createProteinSearch,
  type ProteinRecord,
  type ReleaseDetails,
} from "@genomecanvas/query";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { asksFor, findPlaces, type Place } from "./find-places.js";
import { formatCount, shortName } from "./format.js";
import { KindMark } from "./kind-mark.js";
import { roleColour } from "./role-colours.js";
import { usePhone } from "./use-media.js";
import { type OtherNamesState, useOtherNames } from "./use-other-names.js";

/** Something to do, by the name a reader can type. */
export interface Action {
  readonly label: string;
  readonly run: () => void;
}

/** What the bar offers beside proteins where there is a map to act on. */
export interface MapCommands {
  readonly roles: readonly Category[];
  readonly onPlace: (place: Place) => void;
  readonly actions: readonly Action[];
  readonly openPage: (row: number) => void;
}

interface FindProps {
  readonly details: ReleaseDetails | null;
  /** The edition being searched, whose other names are read when the reader comes to search. */
  readonly edition: Pick<AtlasMap, "folder" | "manifest"> | null;
  readonly categoryLabels: readonly string[];
  /** Called with the chosen protein's row. */
  readonly onChoose: (row: number) => void;
  readonly commands?: MapCommands | undefined;
}

const LIMIT = 8;
const APPLE = /Mac|iPhone|iPad/.test(navigator.platform);
const NOTHING: ReturnType<typeof findPlaces> = { found: [], likely: false };

/** One line of the list: it is what Enter or a click does, and what the line says. */
interface Entry {
  readonly key: string;
  readonly choose: () => void;
  readonly body: ReactNode;
}

interface Section {
  readonly title: string;
  readonly entries: readonly Entry[];
}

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

/** Whether what was typed is this protein's own symbol, accession or name, or one it is found by. */
function isNamed(query: string, protein: ProteinRecord, foundBy: string | undefined): boolean {
  const asked = query.trim().toLowerCase();
  return [protein.geneSymbol, protein.accession, protein.name, foundBy].some(
    (name) => name?.toLowerCase() === asked,
  );
}

/**
 * Find a protein by gene symbol, accession or any name it goes by, and on the
 * map a region, a role or something to do: a combobox (WAI-ARIA 1.2) operated
 * with the arrow keys, Enter and Escape, its result count announced. The everyday names are read when the field first gets the
 * focus; until they arrive, and if they never do, the rest of search works.
 * Disabled, with no placeholder that looks like data, until the names arrive.
 */
export function Find({ details, edition, categoryLabels, onChoose, commands }: FindProps) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Whether the reader came for the bar itself, which then shows what it can do before they type.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    const find = (event: KeyboardEvent) => {
      const command = APPLE ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      const shortcut = command && !event.altKey && event.key.toLowerCase() === "k";
      const slash =
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !(
          event.target instanceof HTMLElement &&
          (event.target.isContentEditable || event.target.matches("input, textarea, select"))
        );
      if (!(shortcut || slash) || !field.current || field.current.disabled) return;
      event.preventDefault();
      field.current.focus();
      field.current.select();
      setAsked(true);
      setOpen(true);
    };
    document.addEventListener("keydown", find);
    return () => document.removeEventListener("keydown", find);
  }, []);
  const listId = `${id}-results`;
  const [query, setQuery] = useState("");
  // The entry the reader moved to, or null while they are on the first. Kept by what it is
  // and not by its place in the list, which changes when the other names arrive.
  const [chosen, setChosen] = useState<string | null>(null);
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
  const typed = query.trim() !== "";
  const roles = commands?.roles;
  const places = useMemo(
    () =>
      roles === undefined || details === null ? NOTHING : findPlaces(query, details.groups, roles),
    [query, details, roles],
  );

  const proteins: Section = {
    title: "Proteins",
    entries: result.rows.flatMap((row, i) => {
      const protein = details?.proteins[row];
      if (protein === undefined) return [];
      return [
        {
          key: protein.accession,
          choose: () => onChoose(row),
          body: (
            <ProteinResult
              protein={protein}
              foundBy={result.foundBy[i] ?? null}
              role={categoryLabels[protein.category] ?? ""}
            />
          ),
        },
      ];
    }),
  };
  const here: Section = {
    title: "On the map",
    entries: places.found.map((place) => ({
      key: place.kind === "region" ? `region ${place.group}` : `role ${place.id}`,
      choose: () => commands?.onPlace(place),
      body: <PlaceResult place={place} />,
    })),
  };
  const firstRow = result.rows[0];
  const first = firstRow === undefined ? undefined : details?.proteins[firstRow];
  const actions = (commands?.actions ?? []).filter(({ label }) => !typed || asksFor(label, query));
  if (commands && first && firstRow !== undefined) {
    const label = pageAction(first);
    if (!actions.some((action) => action.label === label))
      actions.push({ label, run: () => commands.openPage(firstRow) });
  }
  const doing: Section = {
    title: "Actions",
    entries: actions.map(({ label, run }) => ({ key: label, choose: run, body: label })),
  };
  // A region with the word in its name comes before proteins that have it in theirs. Otherwise
  // the best protein stays first, and what is on the map follows at once: below eight proteins
  // a reader would never learn that it was found.
  const placesFirst =
    places.likely &&
    !(first !== undefined && isNamed(query, first, result.foundBy[0]?.name ?? undefined));
  const lead = placesFirst || here.entries.length === 0 ? proteins.entries.length : 1;
  const best: Section = { ...proteins, entries: proteins.entries.slice(0, lead) };
  const others: Section = { title: "More proteins", entries: proteins.entries.slice(lead) };
  const sections = (placesFirst ? [here, best, doing] : [best, here, others, doing]).filter(
    ({ entries }) => entries.length > 0,
  );
  const entries = sections.flatMap((section) => section.entries);
  const at = chosen === null ? -1 : entries.findIndex(({ key }) => key === chosen);
  // Before anything is typed nothing is chosen, so a stray Enter does nothing.
  const active = at >= 0 ? at : typed ? 0 : -1;
  const showing = open && (typed || asked);
  const hasOptions = showing && entries.length > 0;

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

  /** Past either end the list goes round, so the actions are one press from the top. */
  const moveTo = (index: number) => {
    setChosen(entries[(index + entries.length) % entries.length]?.key ?? null);
  };

  const choose = (entry: Entry) => {
    entry.choose();
    setQuery("");
    setChosen(null);
    setOpen(false);
    setAsked(false);
  };

  const nothing = NOTHING_FOUND[otherNames.state.status];
  const { length: found } = places.found;
  const announcement = !(showing && typed)
    ? ""
    : [
        result.total === 0
          ? nothing
          : result.total > result.rows.length
            ? `${formatCount(result.total)} proteins match; the first ${result.rows.length} are listed.`
            : `${formatCount(result.total)} ${result.total === 1 ? "protein matches" : "proteins match"}.`,
        found === 0
          ? ""
          : `${found} ${found === 1 ? "place" : "places"} on the map ${found === 1 ? "matches" : "match"}.`,
        result.total === 0 && actions.length > 0
          ? `${actions.length} ${actions.length === 1 ? "action matches" : "actions match"}.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
  const count = !typed
    ? null
    : result.total === 0
      ? nothing
      : result.total > result.rows.length
        ? `First ${result.rows.length} of ${formatCount(result.total)} matching proteins`
        : placesFirst
          ? // The places may fill the list, and the proteins stand below its edge.
            `${formatCount(result.total)} matching ${result.total === 1 ? "protein" : "proteins"}`
          : null;

  return (
    <div className="protein-search">
      <span className="search-glyph" aria-hidden="true" />
      <label htmlFor={`${id}-input`} className="sr-only">
        {commands ? "Find a protein, region or role" : "Find a protein"}
      </label>
      <input
        id={`${id}-input`}
        ref={field}
        type="search"
        role="combobox"
        aria-expanded={hasOptions}
        aria-controls={hasOptions ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={hasOptions && active >= 0 ? `${listId}-${active}` : undefined}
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
              : commands
                ? "Find a protein, region or role"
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
        onPointerDown={() => {
          setAsked(true);
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
          setAsked(false);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setAsked(true);
            if (entries.length > 0) moveTo(active + 1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (entries.length > 0) moveTo(Math.max(active, 0) - 1);
          } else if (event.key === "Enter") {
            const entry = entries[active];
            if (showing && entry !== undefined) {
              event.preventDefault();
              choose(entry);
            }
          } else if (event.key === "Escape" && showing) {
            event.preventDefault();
            setOpen(false);
            setAsked(false);
          }
        }}
      />
      <kbd className="search-shortcut">/</kbd>
      <p id={`${id}-hint`} className="sr-only">
        {details === null
          ? "Available once the protein names have arrived."
          : "Type, then use the up and down arrows to pick a result and Enter to go to it."}
      </p>
      <p aria-live="polite" className="sr-only" data-testid="find-announcement">
        {announcement}
      </p>
      {showing && typed && !hasOptions ? <p className="search-empty">{nothing}</p> : null}
      {hasOptions ? (
        <div ref={popup} className="search-popup">
          {count !== null ? (
            // Spoken by the announcement above.
            <p aria-hidden="true" className="search-count" data-testid="find-count">
              {count}
            </p>
          ) : null}
          <div
            id={listId}
            ref={list}
            role="listbox"
            aria-label="Search results"
            className="search-results"
          >
            {sections.map((section, s) => (
              // biome-ignore lint/a11y/useSemanticElements: a listbox groups its options with role="group"; a fieldset is not allowed in one
              <div key={section.title} role="group" aria-label={section.title}>
                {s > 0 || section !== best ? (
                  <p aria-hidden="true" className="search-section">
                    {section.title}
                  </p>
                ) : null}
                {section.entries.map((entry) => {
                  const i = entries.indexOf(entry);
                  return (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input handles the keys for its options (aria-activedescendant)
                    <div
                      key={entry.key}
                      tabIndex={-1}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      className="search-result"
                      // Keep focus in the input, so a click chooses before the list closes on blur.
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(entry)}
                    >
                      <span aria-hidden="true" className="search-enter">
                        Enter
                      </span>
                      {entry.body}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** What the action that opens a protein's page is called. */
export const pageAction = (protein: ProteinRecord) => `Open the page of ${shortName(protein)}`;

type FoundBy = ReturnType<ReturnType<typeof createProteinSearch>["find"]>["foundBy"][number];

function ProteinResult({
  protein,
  foundBy,
  role,
}: {
  protein: ProteinRecord;
  foundBy: FoundBy;
  role: string;
}) {
  return (
    <>
      <span className="search-identity">
        <span className="font-semibold">{shortName(protein)}</span>
        {protein.geneSymbol !== null ? (
          <span className="search-accession">{protein.accession}</span>
        ) : null}
      </span>
      {protein.name !== null ? <span className="block">{protein.name}</span> : null}
      {foundBy !== null ? (
        <span className="search-also">
          <span>
            {FOUND_BY[foundBy.of]} <strong>{foundBy.name}</strong>
          </span>{" "}
          <KindMark kind="curated" by={foundBy.sources.join(", ")} />
        </span>
      ) : null}
      <span className="block text-muted text-xs">
        {role}
        {protein.group === null ? " · not on the map" : ""}
      </span>
    </>
  );
}

function PlaceResult({ place }: { place: Place }) {
  if (place.kind === "role")
    return (
      <>
        <span className="search-place">
          <span className="role-dot" style={{ background: roleColour(place.id, [place.id]) }} />
          {place.label}
        </span>
        <span className="block text-muted text-xs">Role · bring out its proteins</span>
      </>
    );
  return (
    <>
      <span className="search-place">{place.label}</span>
      {place.term !== null ? (
        <span className="block text-muted text-xs">Shortened from {place.term}</span>
      ) : null}
      <span className="search-also text-muted text-xs">
        <span>Region of {formatCount(place.size)} proteins</span> <KindMark kind="predicted" />
      </span>
    </>
  );
}
