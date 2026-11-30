import { classesWithoutColour } from "@genomecanvas/ui";
import { useCallback, useEffect, useState } from "react";
import { Legend, Sources, Trust, WhatThisIs } from "./about.js";
import { AtlasView } from "./atlas-view.js";
import { Find } from "./find.js";
import { Focused, Refused } from "./focused.js";
import { GroupsTable } from "./groups-table.js";
import { DETAILS_UNAVAILABLE, type Problem, problemText } from "./messages.js";
import { UnplacedList } from "./unplaced-list.js";
import { useRelease } from "./use-release.js";
import { useView } from "./use-view.js";

export function AtlasPage() {
  const { state, startDetails, retryDetails } = useRelease();
  const [drawProblem, setDrawProblem] = useState<Problem | null>(null);
  // A callback ref, so the map learns of the panel once it exists.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const details =
    state.status === "ready" && state.details.status === "ready" ? state.details.details : null;
  const view = useView(details);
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
    (accession: string) => issue({ type: "focus", entity: accession }),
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

  if (state.status === "loading") {
    return (
      <main className="relative h-full w-full bg-canvas text-ink">
        <Centred>Loading the protein map…</Centred>
      </main>
    );
  }
  if (state.status === "failed") {
    return (
      <main className="relative h-full w-full bg-canvas text-ink">
        <Failure problem={state.problem} />
      </main>
    );
  }

  const { map } = state;
  const problem: Problem | null = uncolourable ? "unknown_classes" : drawProblem;
  const categoryLabels = map.manifest.categories.map((c) => c.label);

  return (
    <main className="relative h-full w-full overflow-hidden bg-canvas text-ink">
      {problem === null ? (
        <AtlasView
          map={map}
          details={details}
          focusedRow={view.focusedRow}
          onChoose={focusRow}
          onProblem={onProblem}
          onPainted={startDetails}
          panel={panel}
        />
      ) : null}

      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex max-h-[48%] flex-col sm:inset-x-auto sm:top-4 sm:bottom-4 sm:left-4 sm:max-h-none sm:w-80">
        <div
          ref={setPanel}
          className="pointer-events-auto flex min-h-0 flex-col gap-3 overflow-y-auto rounded-md border border-line bg-surface p-3"
        >
          <header>
            <h1 className="font-semibold text-base leading-tight">GenomeCanvas</h1>
            <WhatThisIs map={map} />
          </header>

          {map.manifest.sampleNotice ? (
            <p
              data-testid="sample-notice"
              className="rounded-sm border border-line bg-canvas px-2 py-1 text-xs"
            >
              {map.manifest.sampleNotice}
            </p>
          ) : null}

          {state.details.status === "unavailable" ? (
            <div
              role="alert"
              className="rounded-sm border border-line p-2 text-sm"
              data-testid="details-unavailable"
            >
              <p>{DETAILS_UNAVAILABLE}</p>
              <button
                type="button"
                className="mt-2 rounded-sm border border-line px-3 py-1 text-sm hover:bg-canvas"
                onClick={retryDetails}
              >
                Try again
              </button>
            </div>
          ) : null}
          {state.details.status === "loading" ? (
            <p role="status" className="text-muted text-xs">
              Loading protein names…
            </p>
          ) : null}

          <Find details={details} categoryLabels={categoryLabels} onChoose={focusRow} />

          {view.rejection !== null ? <Refused rejection={view.rejection} /> : null}
          {details !== null && view.focusedRow >= 0 ? (
            <Focused
              map={map}
              details={details}
              row={view.focusedRow}
              onFocusAccession={focusAccession}
            />
          ) : null}

          <UnplacedList map={map} details={details} onFocusAccession={focusAccession} />
          <Trust map={map} />
          <Legend map={map} />
          {details !== null ? <GroupsTable details={details} /> : null}
          <Sources map={map} />
        </div>
      </div>

      {problem !== null ? <Failure problem={problem} /> : null}
    </main>
  );
}

function Centred({ children }: { children: string }) {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center p-6 text-muted text-sm">
      {children}
    </div>
  );
}

function Failure({ problem }: { problem: Problem }) {
  const { title, body } = problemText(problem);
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
      <section
        role="alert"
        aria-labelledby="failure-title"
        className="pointer-events-auto max-w-md rounded-md border border-line bg-surface p-6"
      >
        <h2 id="failure-title" className="font-semibold text-lg">
          {title}
        </h2>
        <p className="mt-2 text-muted text-sm">{body}</p>
        {problem === "unreachable" || problem === "damaged" ? (
          <button
            type="button"
            className="mt-4 rounded-sm border border-line px-3 py-1.5 text-sm hover:bg-canvas"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        ) : null}
      </section>
    </div>
  );
}
