import type { Atlas } from "@genomecanvas/engine";
import { fetchManifest, releaseFolder } from "@genomecanvas/query";
import { classesWithoutColour } from "@genomecanvas/ui";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ABOUT_TITLE, AboutMap } from "./about-map.js";
import { arrangePanels } from "./arrange-panels.js";
import { proteinPageHref } from "./atlas-search.js";
import { loadAtlasRenderer } from "./atlas-renderer.js";
import { AtlasView, type ChosenBy } from "./atlas-view.js";
import { Find, type MapCommands, pageAction } from "./find.js";
import type { Place } from "./find-places.js";
import { FloatingPanel } from "./floating-panel.js";
import { Refused } from "./focused.js";
import { shortName } from "./format.js";
import { Frame } from "./frame.js";
import { IconButton } from "./icon-button.js";
import { CloseIcon, InfoIcon } from "./icons.js";
import { Locator } from "./locator.js";
import { DETAILS_UNAVAILABLE, type Problem, problemText } from "./messages.js";
import { PhoneSheet } from "./phone-sheet.js";
import type { SheetPosition } from "./phone-sheet-position.js";
import { FilterNote, RoleKey, RoleList, RoleStrip } from "./role-key.js";
import { ScaleCue } from "./scale-cue.js";
import { ProteinHeading, SelectedProtein } from "./selected-protein.js";
import { signal } from "./signal.js";
import { reviewedRelease, trailSearch } from "./trail.js";
import { TrailReader } from "./trail-reader.js";
import { useClosest } from "./use-closest.js";
import { usePhone } from "./use-media.js";
import { releaseBaseUrl, useRelease } from "./use-release.js";
import { useView } from "./use-view.js";
import type { MapView } from "./view-counts.js";

const NO_ROWS: readonly number[] = [];
const sameCounts = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((n, i) => n === b[i]);
const reducedMotion = () => ({
  reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});
const focusMap = () => document.querySelector<HTMLElement>(".map-surface")?.focus();

export function AtlasPage() {
  const { state, citation, startDetails, retryDetails } = useRelease();
  const [drawProblem, setDrawProblem] = useState<Problem | null>(null);
  const phone = usePhone();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetPosition>("peek");
  // Null while the room on screen decides; a reader's own choice stands until the selection changes.
  const [keyChoice, setKeyChoice] = useState<boolean | null>(null);
  const [keyRoom, setKeyRoom] = useState(true);
  const [content, setContent] = useState(0);
  /** The region a reader asked for by name, whose name then always has a place. */
  const [namedGroup, setNamedGroup] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const atlasRef = useRef<Atlas | null>(null);
  const [counts] = useState(() => signal<readonly number[]>([], sameCounts));
  const [mapView] = useState(() => signal<MapView | null>(null));
  // How the reader came to the selected protein. A click on the map leaves the keys with the map.
  const chosenBy = useRef<ChosenBy | null>("keyboard");
  const heading = useRef<HTMLHeadingElement | null>(null);
  // Whether the last click on the map took a step a double click would have to undo.
  const stepped = useRef(false);
  const movedRef = useRef(false);
  const details =
    state.status === "ready" && state.details.status === "ready" ? state.details.details : null;
  const map = state.status === "ready" ? state.map : null;
  const view = useView(map, details);
  const [initialReplay, setInitialReplay] = useState(() => view.trail.kind === "loading");
  const navigate = useNavigate({ from: "/" });
  const { history } = useRouter();
  const entry = useRef<HTMLAnchorElement>(null);
  const returnFocus = useRef(false);
  const inTrail = view.trail.kind !== "none";
  const hasEntry = map !== null && reviewedRelease(map.manifest);
  const canSearch = details !== null;
  const leaveTrail = () => {
    returnFocus.current = true;
    void navigate({ search: {} });
  };
  useEffect(() => {
    if (!inTrail && returnFocus.current && (hasEntry || canSearch)) {
      returnFocus.current = false;
      (entry.current ?? document.querySelector<HTMLInputElement>(".search-input"))?.focus();
    }
  }, [inTrail, hasEntry, canSearch]);
  // A hidden tab paints no frame, so there is no first paint to protect: a link
  // opened in the background is ready, names and focus, when the reader arrives.
  const mapReady = state.status === "ready";
  useEffect(() => {
    if (!mapReady) return;
    const startIfHidden = () => {
      if (document.visibilityState === "hidden") startDetails();
    };
    startIfHidden();
    document.addEventListener("visibilitychange", startIfHidden);
    return () => document.removeEventListener("visibilitychange", startIfHidden);
  }, [mapReady, startDetails]);
  const uncolourable =
    state.status === "ready" &&
    classesWithoutColour(state.map.manifest.categories.map((c) => c.id)).length > 0;
  useEffect(() => {
    if (uncolourable) startDetails();
  }, [uncolourable, startDetails]);
  const onProblem = useCallback(
    (problem: Problem) => {
      setDrawProblem(problem);
      // Without a map there is no first paint to wait for; search and the lists still work.
      startDetails();
    },
    [startDetails],
  );
  const { issue } = view;
  const viewFocus = view.state.focus;

  const requestedSearch = useRef(false);
  useEffect(() => {
    if (!inTrail && details !== null && requestedSearch.current) {
      requestedSearch.current = false;
      document.querySelector<HTMLInputElement>(".search-input")?.focus();
    }
  }, [inTrail, details]);
  const currentFolder = releaseFolder(releaseBaseUrl()).href;
  const otherFolder = inTrail && map !== null && map.folder.href !== currentFolder;
  const [selectionNotice, setSelectionNotice] = useState("");
  const selectionCheck = useRef<AbortController | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: A different step or release invalidates a pending selection and its notice.
  useEffect(() => {
    setSelectionNotice("");
    return () => selectionCheck.current?.abort();
  }, [view.trail, map]);

  const focusAccession = useCallback(
    async (accession: string, by: ChosenBy = "keyboard") => {
      selectionCheck.current?.abort();
      if (inTrail && map !== null) {
        // The ordinary focus URL opens the current catalogue. Check that it is the one we searched.
        const controller = new AbortController();
        selectionCheck.current = controller;
        let matches = false;
        if (!otherFolder) {
          try {
            const alias = await fetchManifest(new URL(currentFolder), {
              signal: controller.signal,
            });
            matches = alias.sha256 === map.manifest.sha256;
          } catch {
            // A missing current edition must not issue a focus against an unknown catalogue.
          }
        }
        if (controller.signal.aborted) return;
        if (!matches) {
          setSelectionNotice(
            "This protein was selected in the linked edition. Return to the current atlas to find a protein there.",
          );
          return;
        }
      }
      chosenBy.current = by;
      if (issue({ type: "focus", entity: accession })?.ok) {
        stepped.current = by === "pointer" && (inTrail || viewFocus !== accession);
        setAboutOpen(false);
        setSheet("peek");
      }
    },
    [issue, inTrail, viewFocus, map, otherFolder, currentFolder],
  );
  const focusRow = useCallback(
    (row: number, by: ChosenBy = "keyboard") => {
      stepped.current = false;
      const accession = details?.proteins[row]?.accession;
      // Before the names arrive a point has no identifier, so there is nothing to focus.
      if (accession !== undefined) void focusAccession(accession, by);
    },
    [details, focusAccession],
  );

  const { focusedRow, state: viewState, highlightedRole } = view;
  const selected = details?.proteins[focusedRow];
  const selectedRow = selected === undefined ? -1 : focusedRow;
  useEffect(() => {
    if (selectedRow < 0 || inTrail) return;
    if (chosenBy.current !== "pointer") heading.current?.focus({ preventScroll: true });
    chosenBy.current = "keyboard";
  }, [selectedRow, inTrail]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new selection gives the room back to the panel.
  useEffect(() => setKeyChoice(null), [selectedRow]);
  const closest = useClosest(map, inTrail ? -1 : selectedRow);
  const closestRows = closest.status === "ready" ? closest.rows : NO_ROWS;
  const roles = useMemo(
    () => (highlightedRole === null ? viewState.roles : [highlightedRole]),
    [highlightedRole, viewState.roles],
  );

  /** Lets go of the selected protein and hands the keys back to the map. */
  const letGo = useCallback(() => {
    if (inTrail || viewState.focus === null) return;
    // The map stays where it is, whatever part of it a link asked for.
    movedRef.current = true;
    issue({ type: "clear-focus" });
    focusMap();
  }, [inTrail, viewState.focus, issue]);
  const letGoByClick = () => {
    stepped.current = !inTrail && viewState.focus !== null;
    letGo();
  };
  /** The click was the first of two: go back over the step it took, if it took one. */
  const takeBack = () => {
    selectionCheck.current?.abort();
    if (!stepped.current) return false;
    stepped.current = false;
    chosenBy.current = "pointer";
    history.back();
    return true;
  };
  const closeAbout = useCallback(() => {
    setAboutOpen(false);
    document.querySelector<HTMLElement>(".about-toggle")?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // The search uses Escape to clear what was typed into it.
      if (event.target instanceof HTMLInputElement && event.target.value !== "") return;
      if (aboutOpen) closeAbout();
      else letGo();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aboutOpen, closeAbout, letGo]);

  const setRoles = useCallback(
    (next: readonly string[]) =>
      issue(next.length === 0 ? { type: "clear-filter" } : { type: "filter-roles", roles: next }),
    [issue],
  );
  const pointAtRole = useCallback(
    (role: string | null) => issue({ type: "highlight-role", role }),
    [issue],
  );
  const onContent = useCallback(() => setContent((n) => n + 1), []);

  const aboutShown = aboutOpen && !inTrail && map !== null;
  const proteinShown = !aboutShown && !inTrail && selected !== undefined && details !== null;
  const sheetShown = phone && (aboutShown || proteinShown);
  const keyOpen = keyChoice ?? keyRoom;
  const arrange = useCallback(() => {
    const element = stage.current;
    if (element === null)
      return { insets: { left: 0, top: 0, right: 0, bottom: 0 }, covered: [], words: [] };
    const arranged = arrangePanels(element, phone, sheetShown ? sheet : null);
    if (phone) return arranged;
    setKeyRoom(arranged.keyFits);
    // A key about to fold takes no room, so the map goes at once to where it will rest.
    const folds = keyChoice === null && !arranged.keyFits;
    return folds ? { ...arranged, insets: { ...arranged.insets, left: 0 } } : arranged;
  }, [phone, sheetShown, sheet, keyChoice]);
  const problem: Problem | null =
    state.status === "failed" ? state.problem : uncolourable ? "unknown_classes" : drawProblem;

  const detailsUnavailable = state.status === "ready" && state.details.status === "unavailable";
  const trailNeedsRetry = detailsUnavailable && view.trail.kind === "loading";
  const trailProblem =
    view.trail.kind === "refused"
      ? view.trail.message
      : state.status === "failed" || trailNeedsRetry
        ? "The release evidence for this walkthrough could not be loaded."
        : null;
  // Let a cold reading link use the connection first. Once the map is allowed
  // to start, ordinary navigation must keep its renderer and camera in place.
  const waitForEvidence = initialReplay && view.trail.kind === "loading" && trailProblem === null;
  useEffect(() => {
    if (waitForEvidence) {
      if (map !== null) startDetails();
      return;
    }
    if (initialReplay) setInitialReplay(false);
    // Keep the normal atlas's eager renderer download. AtlasView reports a load error.
    void loadAtlasRenderer().catch(() => {});
  }, [waitForEvidence, initialReplay, map, startDetails]);
  const retryEvidence = (
    <button type="button" className="underline" onClick={retryDetails}>
      Retry evidence
    </button>
  );
  const layout = [
    phone,
    aboutShown,
    inTrail ? view.trail.kind : "",
    selectedRow,
    sheetShown ? sheet : "",
    keyOpen,
    viewState.roles.join(),
    content,
    view.rejection === null,
    detailsUnavailable,
  ].join();
  // Without a drawing the map cannot ask for this itself, and the panels still need it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `layout` says that the panels may have moved.
  useLayoutEffect(() => {
    if (atlasRef.current === null) arrange();
  }, [layout, arrange]);

  /** Close enough to compare this protein's backbone with those around it. */
  const compareShapes = (accession: string) => {
    const checked = issue({ type: "compare-shapes", entity: accession });
    if (checked?.ok && checked.command.type === "compare-shapes") {
      setSheet("peek");
      movedRef.current = true;
      atlasRef.current?.compareRow(checked.command.row, reducedMotion());
    }
  };
  const canCompare =
    map !== null &&
    drawProblem === null &&
    Object.keys(map.manifest.shapeFiles ?? {}).length > 0 &&
    selected?.group !== null;

  /** Moves the map as the reader asked, so the address follows it. */
  const goTo = (move: (atlas: Atlas) => void) => {
    setAboutOpen(false);
    if (atlasRef.current !== null) {
      movedRef.current = true;
      move(atlasRef.current);
    }
    focusMap();
  };
  const goToPlace = (place: Place) => {
    if (place.kind === "role") {
      if (setRoles([place.id])?.ok) goTo(() => {});
      return;
    }
    const checked = issue({ type: "show-group", group: place.group });
    if (!checked?.ok || checked.command.type !== "show-region") return;
    const { region } = checked.command;
    setNamedGroup(place.group);
    goTo((atlas) => atlas.showRegion(region, reducedMotion()));
  };
  const openPage = (row: number) => {
    const accession = details?.proteins[row]?.accession;
    if (map !== null && accession !== undefined)
      window.location.assign(proteinPageHref(accession, map.manifest));
  };
  const commands: MapCommands | undefined =
    map === null || inTrail || problem !== null
      ? undefined
      : {
          roles: map.manifest.categories,
          onPlace: goToPlace,
          openPage,
          actions: [
            {
              label: "Show every protein",
              run: () => {
                if (issue({ type: "show-all" })?.ok) goTo((atlas) => atlas.fit(reducedMotion()));
              },
            },
            ...(viewState.roles.length === 0
              ? []
              : [
                  {
                    label: "Show every role",
                    run: () => {
                      setRoles([]);
                      focusMap();
                    },
                  },
                ]),
            ...(selected === undefined
              ? []
              : [{ label: pageAction(selected), run: () => openPage(selectedRow) }]),
          ],
        };

  const trailNotice = (
    <div className="trail-notice">
      {trailProblem ? (
        <p role="alert">{trailProblem}</p>
      ) : (
        <p role="status">Reading the walkthrough evidence…</p>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        {trailNeedsRetry ? retryEvidence : null}
        <button type="button" className="trail-exit" onClick={leaveTrail}>
          Return to atlas
        </button>
      </div>
    </div>
  );

  return (
    <Frame
      variant="map"
      skipLabel="Skip to the map"
      mainClassName="atlas-main"
      tools={
        inTrail || map === null ? null : (
          <IconButton
            label={ABOUT_TITLE}
            expanded={aboutShown}
            className="about-toggle"
            onClick={() => {
              setSheet(aboutShown ? "peek" : "half");
              setAboutOpen(!aboutShown);
            }}
          >
            <InfoIcon />
          </IconButton>
        )
      }
      search={
        otherFolder ? (
          <button
            type="button"
            className="trail-exit"
            onClick={() => {
              requestedSearch.current = true;
              leaveTrail();
            }}
          >
            Search the current atlas
          </button>
        ) : (
          <Find
            details={details}
            edition={map}
            categoryLabels={map?.manifest.categories.map((c) => c.label) ?? []}
            onChoose={focusRow}
            commands={commands}
          />
        )
      }
    >
      {map === null ? (
        <div className="atlas-status">
          {problem !== null ? <Failure problem={problem} /> : null}
          {problem === null && !inTrail ? <p role="status">Loading the protein map…</p> : null}
          {inTrail ? trailNotice : null}
        </div>
      ) : (
        <div className="map-stage" ref={stage} data-phone={phone}>
          <h1 className="sr-only">Human proteome</h1>
          {problem !== null ? (
            <div className="atlas-status">
              <Failure problem={problem} />
            </div>
          ) : !waitForEvidence ? (
            <AtlasView
              map={map}
              details={details}
              atlasRef={atlasRef}
              focusedRow={view.focusedRow}
              closest={closestRows}
              roles={roles}
              fitUnplacedStep={view.trail.kind === "ready"}
              arrange={arrange}
              layout={layout}
              refocus={sheetShown ? sheet : ""}
              region={viewState.region}
              namedGroup={namedGroup}
              address={view.address}
              arrived={view.arrived}
              movedRef={movedRef}
              onRegion={view.keepRegion}
              counts={counts}
              view={mapView}
              onChoose={focusRow}
              onLetGo={letGoByClick}
              onTakeBack={takeBack}
              onProblem={onProblem}
              onPainted={startDetails}
            />
          ) : null}

          <div className="map-notices">
            {view.rejection !== null ? <Refused rejection={view.rejection} /> : null}
            {detailsUnavailable && !trailNeedsRetry ? (
              <div role="alert" className="map-notice" data-testid="details-unavailable">
                <p>{DETAILS_UNAVAILABLE}</p>
                {retryEvidence}
              </div>
            ) : null}
          </div>

          {/* Without a map nothing is in view, so there is nothing to count or to filter. */}
          {problem !== null || sheetShown || (phone && inTrail) ? null : phone ? (
            <RoleStrip
              map={map}
              counts={counts}
              roles={viewState.roles}
              onRoles={setRoles}
              onPoint={pointAtRole}
            />
          ) : (
            <RoleKey
              map={map}
              counts={counts}
              roles={viewState.roles}
              onRoles={setRoles}
              onPoint={pointAtRole}
              open={keyOpen}
              onOpen={setKeyChoice}
              fixed={inTrail}
            />
          )}
          {problem === null && sheetShown && viewState.roles.length > 0 ? (
            <FilterNote
              map={map}
              roles={viewState.roles}
              onClear={() => {
                setRoles([]);
                focusMap();
              }}
            />
          ) : null}

          {sheetShown ? null : (
            <div className="map-foot">
              {problem === null ? <ScaleCue /> : null}
              {map.manifest.sampleNotice ? (
                <p data-testid="sample-notice" className="sample-notice">
                  {map.manifest.sampleNotice}
                </p>
              ) : null}
              {!inTrail && hasEntry && !proteinShown ? (
                <Link
                  ref={entry}
                  to="/"
                  search={trailSearch("p53", map.manifest.sha256)}
                  className="trail-entry"
                >
                  Follow p53 and titin <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </div>
          )}

          {proteinShown && !phone && selected.group !== null && problem === null ? (
            <Locator map={map} row={selectedRow} view={mapView} />
          ) : null}

          {proteinShown ? (
            <div className="contents" data-testid="focused">
              <Panel
                phone={phone}
                title={shortName(selected)}
                heading={(titleId) => (
                  <ProteinHeading
                    map={map}
                    protein={selected}
                    titleId={titleId}
                    headingRef={(element) => {
                      heading.current = element;
                    }}
                  />
                )}
                sheet={sheet}
                onSheet={setSheet}
                onClose={letGo}
              >
                <SelectedProtein
                  key={selectedRow}
                  map={map}
                  details={details}
                  row={selectedRow}
                  closest={closest}
                  onChoose={focusRow}
                  onFocusAccession={focusAccession}
                  onCompare={canCompare ? () => compareShapes(selected.accession) : undefined}
                  onContent={onContent}
                />
              </Panel>
            </div>
          ) : null}
          {aboutShown ? (
            <Panel
              phone={phone}
              title={ABOUT_TITLE}
              sheet={sheet}
              onSheet={setSheet}
              onClose={closeAbout}
            >
              <AboutMap map={map} details={details} onFocusAccession={focusAccession} />
            </Panel>
          ) : null}
          {inTrail ? (
            <aside
              className="floating-panel trail-panel"
              data-cover={phone ? "trail" : "panel"}
              aria-label="Protein walkthrough"
            >
              <div className="floating-panel-head trail-head">
                <p className="floating-panel-title">Protein walkthrough</p>
                <IconButton label="Close the walkthrough" onClick={leaveTrail}>
                  <CloseIcon />
                </IconButton>
              </div>
              {selectionNotice ? (
                <p role="alert" className="trail-selection">
                  {selectionNotice}
                </p>
              ) : null}
              {view.trail.kind === "ready" ? (
                <TrailReader
                  key={view.trail.evidence.step}
                  map={map}
                  details={details}
                  citation={citation ?? map.manifest}
                  evidence={view.trail.evidence}
                  leave={leaveTrail}
                />
              ) : (
                trailNotice
              )}
              {phone && view.trail.kind === "ready" && problem === null ? (
                <details className="note trail-key">
                  <summary>Protein roles</summary>
                  <RoleList map={map} counts={counts} />
                </details>
              ) : null}
            </aside>
          ) : null}
        </div>
      )}
    </Frame>
  );
}

/** What a reader opened over the map: a floating panel, or on a phone the sheet. */
function Panel({
  phone,
  title,
  heading,
  sheet,
  onSheet,
  onClose,
  children,
}: {
  phone: boolean;
  title: string;
  heading?: (titleId: string) => ReactNode;
  sheet: SheetPosition;
  onSheet: (position: SheetPosition) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return phone ? (
    <PhoneSheet
      title={title}
      heading={heading}
      position={sheet}
      onPositionChange={onSheet}
      onClose={onClose}
    >
      {children}
    </PhoneSheet>
  ) : (
    <FloatingPanel title={title} heading={heading} onClose={onClose} className="map-panel">
      {children}
    </FloatingPanel>
  );
}

function Failure({ problem }: { problem: Problem }) {
  const { title, body } = problemText(problem);
  return (
    <section role="alert" aria-labelledby="failure-title" className="atlas-failure">
      <h2 id="failure-title" className="rail-title">
        {title}
      </h2>
      <p>{body}</p>
      {problem === "unreachable" || problem === "damaged" || problem === "graphics_unavailable" ? (
        <button className="underline" type="button" onClick={() => window.location.reload()}>
          Reload page
        </button>
      ) : null}
    </section>
  );
}
