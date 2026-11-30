import {
  type AtlasMap,
  loadDetails,
  loadMap,
  type ReleaseDetails,
  ReleaseError,
  UNREACHABLE_CODES,
} from "@genomecanvas/query";
import { useCallback, useEffect, useState } from "react";
import { type Problem, problemFor } from "./messages.js";

/** The second stage, which arrives after the map is on screen. */
export type DetailsState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly details: ReleaseDetails }
  | { readonly status: "unavailable" };

export type ReleaseState =
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly problem: Problem }
  | { readonly status: "ready"; readonly map: AtlasMap; readonly details: DetailsState };

/** The one place the app learns where its data lives. */
export function releaseBaseUrl(): URL {
  const configured = import.meta.env.VITE_RELEASE_BASE_URL;
  return new URL(
    configured && configured.length > 0 ? configured : "/release/atlas-sample/",
    window.location.href,
  );
}

/**
 * Load the release in two stages. The map draws from the first. If the second
 * does not arrive, the map stays and the reader can try again; if it arrives
 * damaged or disagrees with the map, the whole release is refused, because the
 * points may be what is wrong.
 */
export function useRelease(): {
  state: ReleaseState;
  /** Ask for the second stage: once the map is on screen, or at once if it cannot be drawn. */
  startDetails: () => void;
  retryDetails: () => void;
} {
  const [state, setState] = useState<ReleaseState>({ status: "loading" });
  // 0 until the map is on screen, so the names never compete with the first paint for bandwidth.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadMap(releaseBaseUrl(), { signal: controller.signal }).then(
      (map) => setState({ status: "ready", map, details: { status: "loading" } }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("The map could not be loaded:", error);
        setState({ status: "failed", problem: problemFor(error) });
      },
    );
    return () => controller.abort();
  }, []);

  const map = state.status === "ready" ? state.map : null;
  useEffect(() => {
    if (map === null || attempt === 0) return;
    const controller = new AbortController();
    setState({ status: "ready", map, details: { status: "loading" } });
    loadDetails(map, { signal: controller.signal }).then(
      (details) => {
        performance.mark("gc:names-ready");
        setState({ status: "ready", map, details: { status: "ready", details } });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("The protein names could not be loaded:", error);
        if (error instanceof ReleaseError && UNREACHABLE_CODES.has(error.code)) {
          setState({ status: "ready", map, details: { status: "unavailable" } });
        } else {
          setState({ status: "failed", problem: problemFor(error) });
        }
      },
    );
    return () => controller.abort();
  }, [map, attempt]);

  const startDetails = useCallback(() => setAttempt((n) => (n === 0 ? 1 : n)), []);
  const retryDetails = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, startDetails, retryDetails };
}
