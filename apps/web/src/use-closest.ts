import { type AtlasMap, type CloseProtein, loadClosest } from "@genomecanvas/query";
import { useEffect, useState } from "react";

/** A protein's closest proteins. "none" when the edition has no list, or the protein no summary. */
export type ClosestReading =
  | { readonly status: "none" | "loading" | "failed" }
  | {
      readonly status: "ready";
      readonly proteins: readonly CloseProtein[];
      readonly rows: readonly number[];
      readonly method: string;
    };

const NONE: ClosestReading = { status: "none" };
const LOADING: ClosestReading = { status: "loading" };

export function useClosest(map: AtlasMap | null, row: number): ClosestReading {
  const [read, setRead] = useState<{ map: AtlasMap; row: number; value: ClosestReading } | null>(
    null,
  );
  useEffect(() => {
    if (map === null || row < 0) return;
    const controller = new AbortController();
    const settle = (value: ClosestReading) => {
      if (!controller.signal.aborted) setRead({ map, row, value });
    };
    loadClosest(map, row, { signal: controller.signal }).then(
      (closest) => {
        if (closest === null || closest.proteins.length === 0) return settle(NONE);
        const { proteins, method } = closest;
        settle({ status: "ready", proteins, method, rows: proteins.map((p) => p.row) });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("The closest proteins could not be loaded:", error);
        settle({ status: "failed" });
      },
    );
    return () => controller.abort();
  }, [map, row]);
  if (map === null || row < 0) return NONE;
  // Another protein's list is never shown while this one's is on its way.
  return read !== null && read.map === map && read.row === row ? read.value : LOADING;
}
