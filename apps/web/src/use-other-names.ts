import { type AtlasMap, loadOtherNames, type OtherNames } from "@genomecanvas/query";
import { useCallback, useEffect, useRef, useState } from "react";

type Edition = Pick<AtlasMap, "folder" | "manifest">;

export type OtherNamesState =
  | { readonly status: "waiting" | "reading" | "failed" }
  /** Null when the edition was published without other names. */
  | { readonly status: "ready"; readonly names: OtherNames | null };

const WAITING: OtherNamesState = { status: "waiting" };

/**
 * The names proteins are also known by, asked for only when `request` is first
 * called: they are a large file that most visits never need. Asking again after
 * a failure tries again.
 */
export function useOtherNames(edition: Edition | null) {
  const [state, setState] = useState<OtherNamesState>(WAITING);
  const reading = useRef<AbortController | null>(null);

  // Another edition has other names. Nothing read for the last one may be used for it.
  useEffect(() => {
    if (edition === null) return;
    return () => {
      reading.current?.abort();
      reading.current = null;
      setState(WAITING);
    };
  }, [edition]);

  const request = useCallback(() => {
    if (edition === null || reading.current !== null) return;
    const controller = new AbortController();
    reading.current = controller;
    setState({ status: "reading" });
    loadOtherNames(edition, { signal: controller.signal }).then(
      (names) => {
        if (!controller.signal.aborted) setState({ status: "ready", names });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("The other names of proteins could not be loaded:", error);
        reading.current = null;
        setState({ status: "failed" });
      },
    );
  }, [edition]);

  return { state, request };
}
