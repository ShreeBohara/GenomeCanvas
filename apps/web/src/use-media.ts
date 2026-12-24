import { useCallback, useSyncExternalStore } from "react";
import { PHONE_WIDTH } from "./map-layout.js";

/** Whether a media query matches now, kept up to date. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", listener);
      return () => list.removeEventListener("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

export const usePhone = () => useMedia(`(max-width: ${PHONE_WIDTH}px)`);
