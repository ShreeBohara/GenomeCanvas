import { fetchManifest, releaseFolder } from "@genomecanvas/query";
import { classesWithoutColour } from "@genomecanvas/ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Legend, Sources, Trust, WhatThisIs } from "./about.js";
import { loadAtlasRenderer } from "./atlas-renderer.js";
import { AtlasView } from "./atlas-view.js";
import { Find } from "./find.js";
import { Focused, Refused } from "./focused.js";
import { shortName } from "./format.js";
import { Frame } from "./frame.js";
import { GroupsTable } from "./groups-table.js";
import { DETAILS_UNAVAILABLE, type Problem, problemText } from "./messages.js";
import { reviewedRelease, trailSearch } from "./trail.js";
import { TrailReader } from "./trail-reader.js";
import { UnplacedList } from "./unplaced-list.js";
import { useTheme } from "./theme.js";
import { releaseBaseUrl, useRelease } from "./use-release.js";
import { useView } from "./use-view.js";

export function AtlasPage() {
  const { state, citation, startDetails, retryDetails } = useRelease();
  const [drawProblem, setDrawProblem] = useState<Problem | null>(null);
  const [disclosure, setDisclosure] = useState<{ accession: string | null; open: boolean } | null>(
    null,
  );
  const notesBody = useRef<HTMLDivElement>(null);
  const details =
    state.status === "ready" && state.details.status === "ready" ? state.details.details : null;
  const map = state.status === "ready" ? state.map : null;
  const view = useView(map, details);
  // The map reads its colours when it is drawn and again when the system's
  // theme changes; a theme the reader picks redraws it.
  const { changes: themeChanges } = useTheme();
  const [initialReplay, setInitialReplay] = useState(() => view.trail.kind === "loading");
  const navigate = useNavigate({ from: "/" });
  const entry = useRef<HTMLAnchorElement>(null);
  const returnFocus = useRef(false);
  const inTrail = view.trail.kind !== "none";
  const hasEntry = map !== null && reviewedRelease(map.manifest);
  const canSearch = details !== null;
  const leaveTrail = () => {
    returnFocus.current = true;
    setDisclosure(null);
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
    async (accession: string) => {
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
      if (issue({ type: "focus", entity: accession })?.ok) {
        setDisclosure({ accession, open: true });
        notesBody.current?.scrollTo(0, 0);
      }
    },
    [issue, inTrail, map, otherFolder, currentFolder],
  );
  const focusRow = useCallback(
    (row: number) => {
      const accession = details?.proteins[row]?.accession;
      // Before the names arrive a point has no identifier, so there is nothing to focus.
      if (accession !== undefined) focusAccession(accession);
    },
    [details, focusAccession],
  );

  const selected = details?.proteins[view.focusedRow];
  const accession = selected?.accession ?? null;
  const notesOpen = disclosure?.accession === accession ? disclosure.open : selected !== undefined;
  useEffect(() => {
    if (selected) notesBody.current?.scrollTo(0, 0);
  }, [selected]);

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
        <div className="atlas-workspace">
          <section className="map-column" aria-labelledby="map-title">
            <div className="map-heading">
              <h1 id="map-title">Human proteome</h1>
              <WhatThisIs map={map} />
              {map.manifest.sampleNotice ? (
                <p data-testid="sample-notice" className="sample-notice">
                  {map.manifest.sampleNotice}
                </p>
              ) : null}
            </div>
            {view.rejection !== null ? <Refused rejection={view.rejection} /> : null}
            {detailsUnavailable && !trailNeedsRetry ? (
              <div role="alert" className="release-warning" data-testid="details-unavailable">
                <p>{DETAILS_UNAVAILABLE}</p>
                {retryEvidence}
              </div>
            ) : null}
            <div className="map-field">
              {problem !== null ? (
                <Failure problem={problem} />
              ) : !waitForEvidence ? (
                <AtlasView
                  key={themeChanges}
                  map={map}
                  details={details}
                  focusedRow={view.focusedRow}
                  fitUnplacedStep={view.trail.kind === "ready"}
                  onChoose={focusRow}
                  onCompare={(accession) => issue({ type: "compare-shapes", entity: accession })}
                  onProblem={onProblem}
                  onPainted={startDetails}
                />
              ) : null}
            </div>
            <div className="map-caption">
              <span className="evidence-tag predicted">
                {Object.keys(map.manifest.shapeFiles ?? {}).length > 0
                  ? "Predicted positions and shapes"
                  : "Predicted positions"}
              </span>
              {!inTrail && hasEntry ? (
                <Link
                  ref={entry}
                  to="/"
                  search={trailSearch("p53", map.manifest.sha256)}
                  className="trail-entry"
                >
                  Follow p53 and titin <span aria-hidden="true">→</span>
                </Link>
              ) : otherFolder ? null : (
                <span className="map-operation">Select a protein</span>
              )}
            </div>
          </section>
          {inTrail ? (
            <aside className="atlas-notes trail-panel" aria-label="Protein walkthrough">
              {selectionNotice ? <p role="alert">{selectionNotice}</p> : null}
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
            </aside>
          ) : (
            <aside
              className="atlas-notes"
              data-open={notesOpen}
              aria-label="Protein roles and map notes"
            >
              <button
                type="button"
                className="notes-handle"
                aria-expanded={notesOpen}
                aria-controls="atlas-notes-body"
                onClick={() => setDisclosure({ accession, open: !notesOpen })}
              >
                {selected
                  ? `Protein details · ${shortName(selected)}`
                  : "Protein roles & map notes"}
              </button>
              <div id="atlas-notes-body" className="notes-body" ref={notesBody}>
                {details !== null && view.focusedRow >= 0 ? (
                  <Focused
                    map={map}
                    details={details}
                    row={view.focusedRow}
                    onFocusAccession={focusAccession}
                  />
                ) : null}
                <Legend map={map} />
                <div className="notes-section">
                  <h2 className="rail-title">Map notes</h2>
                  <Trust map={map} />
                  <UnplacedList map={map} details={details} onFocusAccession={focusAccession} />
                  {details !== null ? <GroupsTable details={details} /> : null}
                  <Sources map={map} />
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </Frame>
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
