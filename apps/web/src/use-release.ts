import {
  type AtlasMap,
  fetchManifest,
  loadDetails,
  loadMap,
  releaseFolder,
  type ReleaseDetails,
  ReleaseError,
  UNREACHABLE_CODES,
} from "@genomecanvas/query";
import { useSearch } from "@tanstack/react-router";
import { editionAlternate, editionFolder, reviewedProfile, trailAddress } from "./trail.js";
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
    window.location.origin,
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
  citation: AtlasMap["manifest"] | null;
  /** Ask for the second stage: once the map is on screen, or at once if it cannot be drawn. */
  startDetails: () => void;
  retryDetails: () => void;
} {
  const address = trailAddress(useSearch({ from: "/" }));
  const profile = reviewedProfile(address);
  const pin = profile !== undefined && address.kind === "requested" ? address.release : undefined;
  const current = releaseFolder(releaseBaseUrl());
  const folder = editionFolder(current, profile).href;
  const alternate = editionAlternate(current, folder, profile);
  const [warm, setWarm] = useState<Extract<ReleaseState, { status: "ready" }> | null>(null);
  const [citation, setCitation] = useState<AtlasMap["manifest"] | null>(null);
  const [loadedPin, setLoadedPin] = useState(pin);
  const [state, setState] = useState<ReleaseState>({ status: "loading" });
  // 0 until the map is on screen, so the names never compete with the first paint for bandwidth.
  const [attempt, setAttempt] = useState(0);

  // Discard the previous edition synchronously. Back or exit must never paint old rows under a new URL.
  if (loadedPin !== pin) {
    setLoadedPin(pin);
    const same =
      pin !== undefined &&
      state.status === "ready" &&
      state.details.status === "ready" &&
      state.map.manifest.sha256 === pin &&
      state.map.folder.href === folder
        ? state
        : null;
    setWarm(same);
    setCitation(null);
    setState(same ? { ...same, details: { status: "loading" } } : { status: "loading" });
    setAttempt(0);
  }

  useEffect(() => {
    const controller = new AbortController();
    const options = {
      signal: controller.signal,
      ...(alternate === undefined ? {} : { alternateFolder: new URL(alternate) }),
      ...(pin === undefined ? {} : { manifestPin: pin }),
    };
    // Warm entry needs only the immutable citation. Keep the checked map, its camera and its rows.
    const read = warm
      ? fetchManifest(warm.map.folder, options).then((source) => ({
          state: warm,
          citation: source,
        }))
      : loadMap(folder, options).then((map) => ({
          state: { status: "ready", map, details: { status: "loading" } } as const,
          citation: map.manifest,
        }));
    read.then(
      (result) => {
        if (controller.signal.aborted) return;
        setCitation(result.citation);
        setState(result.state);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("The map could not be loaded:", error);
        setState({ status: "failed", problem: problemFor(error) });
      },
    );
    return () => controller.abort();
  }, [folder, pin, alternate, warm]);

  const map = state.status === "ready" ? state.map : null;
  useEffect(() => {
    if (map === null || attempt === 0 || warm !== null) return;
    const controller = new AbortController();
    setState({ status: "ready", map, details: { status: "loading" } });
    loadDetails(map, { signal: controller.signal }).then(
      (details) => {
        if (controller.signal.aborted) return;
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
  }, [map, attempt, warm]);

  const startDetails = useCallback(() => setAttempt((n) => (n === 0 ? 1 : n)), []);
  const retryDetails = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, citation, startDetails, retryDetails };
}
