// The regions' names over the map: which ones, how wide they are drawn, and how
// many a view has room for. The names themselves come from the release.
import type { Group, ReleaseDetails } from "@genomecanvas/query";
import { useEffect, useMemo, useState } from "react";

export const NAME_HEIGHT = 18;
const NAME_SIZE = "600 12px";

export interface RegionName {
  readonly group: Group;
  readonly text: string;
  /** As drawn, with the 4 px either side of it. */
  readonly width: number;
}

function drawnFace(): string {
  const style = getComputedStyle(document.documentElement);
  return `${NAME_SIZE} ${style.getPropertyValue("--gc-font-condensed").trim()}`;
}

/** Named groups, largest first, each measured once in the face it is drawn in. */
export function useRegionNames(details: ReleaseDetails | null): readonly RegionName[] {
  const [face, setFace] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const font = drawnFace();
    const use = () => {
      if (current) setFace(font);
    };
    // A name measured before its face arrives would be given another face's width.
    document.fonts.load(font).then(use, use);
    return () => {
      current = false;
    };
  }, []);
  return useMemo(() => {
    if (details === null || face === null) return [];
    const context = document.createElement("canvas").getContext("2d");
    if (context !== null) context.font = face;
    return [...details.groups]
      .sort((a, b) => b.size - a.size || a.group - b.group)
      .flatMap((group) => {
        const text = group.label;
        if (text === null) return [];
        // A rough width if the browser gives no 2D context to measure with.
        return [{ group, text, width: (context?.measureText(text).width ?? 7 * text.length) + 8 }];
      });
  }, [details, face]);
}

/**
 * Where the middle of a name stands: over its region, or moved sideways to stay
 * within the map's edges while its region is still under the words.
 */
export function slide(x: number, width: number, left: number, right: number): number {
  const on = Math.min(Math.max(x, left + width / 2), right - width / 2);
  return Math.abs(on - x) <= width / 2 - 4 ? on : x;
}

/** A short set over the whole map and more, closer together, once a reader zooms in. */
export function nameRoom(phone: boolean, zoomedIn: boolean): { most: number; gap: number } {
  if (phone) return zoomedIn ? { most: 10, gap: 20 } : { most: 7, gap: 24 };
  return zoomedIn ? { most: 24, gap: 28 } : { most: 16, gap: 40 };
}
