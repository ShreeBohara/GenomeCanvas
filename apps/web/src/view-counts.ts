// How many placed proteins of each role a reader can see: inside the window and
// not under a panel. Counted from the release's points each time the view moves.
import type { Points } from "@genomecanvas/query";
import { type Box, inside } from "./map-layout.js";

export interface MapView {
  readonly cx: number;
  readonly cy: number;
  readonly zoom: number;
  readonly width: number;
  readonly height: number;
}

export function countRoles(
  points: Pick<Points, "x" | "y" | "category">,
  roles: number,
  view: MapView | null,
  covered: readonly Box[] = [],
): number[] {
  const counts = new Array<number>(roles).fill(0);
  const { x, y, category } = points;
  for (let row = 0; row < category.length; row++) {
    const wx = x[row] as number;
    // A protein without a position is on no part of the map.
    if (Number.isNaN(wx)) continue;
    if (view !== null) {
      const sx = (wx - view.cx) * view.zoom + view.width / 2;
      const sy = view.height / 2 - ((y[row] as number) - view.cy) * view.zoom;
      if (sx < 0 || sy < 0 || sx > view.width || sy > view.height) continue;
      if (inside(covered, sx, sy)) continue;
    }
    const role = category[row] as number;
    counts[role] = (counts[role] ?? 0) + 1;
  }
  return counts;
}
