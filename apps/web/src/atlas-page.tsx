import { Link, useNavigate } from "@tanstack/react-router";
import { classesWithoutColour } from "@genomecanvas/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Legend, Sources, Trust, WhatThisIs } from "./about.js";
import { AtlasView } from "./atlas-view.js";
import { Find } from "./find.js";
import { Focused, Refused } from "./focused.js";
import { shortName } from "./format.js";
import { GroupsTable } from "./groups-table.js";
import { DETAILS_UNAVAILABLE, type Problem, problemText } from "./messages.js";
import { TrailReader } from "./trail-reader.js";
import { reviewedRelease, trailSearch } from "./trail.js";
import { UnplacedList } from "./unplaced-list.js";
import { useRelease } from "./use-release.js";
import { useView } from "./use-view.js";

export function AtlasPage() {
  const { state, startDetails, retryDetails } = useRelease();
  const [drawProblem, setDrawProblem] = useState<Problem | null>(null);
  const [disclosure, setDisclosure] = useState<{ accession: string | null; open: boolean } | null>(
    null,
  );
  const notesBody = useRef<HTMLDivElement>(null);
  const details =
    state.status === "ready" && state.details.status === "ready" ? state.details.details : null;
  const map = state.status === "ready" ? state.map : null;
  const view = useView(map, details);
  const navigate = useNavigate({ from: "/" });
  const entry = useRef<HTMLAnchorElement>(null);
  const returnFocus = useRef(false);
  const inTrail = view.trail.kind !== "none";
  const leaveTrail = () => {
    returnFocus.current = true;
    setDisclosure(null);
    void navigate({ search: {} });
  };
  useEffect(() => {
    if (!inTrail && returnFocus.current) {
      returnFocus.current = false;
      (entry.current ?? document.querySelector<HTMLInputElement>(".search-input"))?.focus();
    }
  }, [inTrail]);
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

  const focusAccession = useCallback(
    (accession: string) => {
      if (issue({ type: "focus", entity: accession })?.ok) {
        setDisclosure({ accession, open: true });
        notesBody.current?.scrollTo(0, 0);
      }
    },
    [issue],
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

  const trailProblem =
    view.trail.kind === "refused"
      ? view.trail.message
      : state.status === "failed" ||
          (state.status === "ready" && state.details.status === "unavailable")
        ? "The release evidence for this walkthrough could not be loaded."
        : null;
  const trailNotice = (
    <div className="trail-notice">
      {trailProblem ? (
        <p role="alert">{trailProblem}</p>
      ) : (
        <p role="status">Reading the walkthrough evidence…</p>
      )}
      <button type="button" className="trail-exit" onClick={leaveTrail}>
        Return to atlas
      </button>
    </div>
  );

  return (
    <main className="atlas-shell">
      <header className="masthead">
        <div className="wordmark">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          GenomeCanvas
          {map !== null ? (
            <i className="taxon" lang="la">
              Homo sapiens
            </i>
          ) : null}
        </div>
        <Find
          details={details}
          categoryLabels={map?.manifest.categories.map((c) => c.label) ?? []}
          onChoose={focusRow}
        />
      </header>
      {map === null ? (
        <div className="atlas-status">
          {problem === null ? (
            <p role="status">Loading the protein map…</p>
          ) : (
            <Failure problem={problem} />
          )}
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
            {state.status === "ready" && state.details.status === "unavailable" ? (
              <div role="alert" className="release-warning" data-testid="details-unavailable">
                <p>{DETAILS_UNAVAILABLE}</p>
                <button type="button" className="underline" onClick={retryDetails}>
                  Try again
                </button>
              </div>
            ) : null}
            <div className="map-field">
              {problem === null ? (
                <AtlasView
                  map={map}
                  details={details}
                  focusedRow={view.focusedRow}
                  fitUnplacedStep={view.trail.kind === "ready"}
                  onChoose={focusRow}
                  onProblem={onProblem}
                  onPainted={startDetails}
                />
              ) : (
                <Failure problem={problem} />
              )}
            </div>
            <div className="map-caption">
              <span className="evidence-tag predicted">Predicted positions</span>
              {!inTrail && reviewedRelease(map.manifest) ? (
                <Link
                  ref={entry}
                  to="/"
                  search={trailSearch("p53", map.manifest.sha256)}
                  className="trail-entry"
                >
                  Follow p53 and titin <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <span className="map-operation">Select a protein</span>
              )}
            </div>
          </section>
          {inTrail ? (
            <aside className="atlas-notes trail-panel" aria-label="Protein walkthrough">
              {view.trail.kind === "ready" ? (
                <TrailReader
                  key={view.trail.evidence.step}
                  map={map}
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
    </main>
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
      {problem === "unreachable" || problem === "damaged" ? (
        <button className="underline" type="button" onClick={() => window.location.reload()}>
          Try again
        </button>
      ) : null}
    </section>
  );
}
