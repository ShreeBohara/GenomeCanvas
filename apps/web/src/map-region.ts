// Parts of the map as the address writes them, and where a group's proteins
// stand. In the release's own units, so a link shows the same part on a screen
// of any size, and marked with the layout they belong to, because the same
// numbers are another place on a map laid out again.
import type { MapRegion } from "@genomecanvas/protocol";
import type { Points } from "@genomecanvas/query";

type Places = Pick<Points, "x" | "y">;

/** The middle, across and up, the width and the height, then the layout's mark. */
export function regionText({ x, y, width, height }: MapRegion, layout: string): string {
  return [x, y, width, height]
    .map((n) => String(Number(n.toFixed(3))))
    .concat(layout)
    .join(",");
}

/** What an address asks for. Anything but four numbers and a mark is left for the command to refuse. */
export function readRegion(text: string): { region: MapRegion; layout: string | undefined } {
  const parts = text.split(",");
  const number = (i: number) =>
    parts.length !== 5 || parts[i]?.trim() === "" ? Number.NaN : Number(parts[i]);
  return {
    region: { x: number(0), y: number(1), width: number(2), height: number(3) },
    layout: parts.length === 5 ? parts[4] : undefined,
  };
}

/** The box that leaves out `trim` of the rows at each end of either axis; null with no place. */
function boxOf({ x, y }: Places, rows: Iterable<number>, trim: number): MapRegion | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const row of rows) {
    const px = x[row];
    const py = y[row];
    if (px === undefined || py === undefined || Number.isNaN(px)) continue;
    xs.push(px);
    ys.push(py);
  }
  if (xs.length === 0) return null;
  const ends = (values: number[]): [number, number] => {
    values.sort((a, b) => a - b);
    const cut = Math.floor(values.length * trim);
    return [values[cut] as number, values[values.length - 1 - cut] as number];
  };
  const [left, right] = ends(xs);
  const [low, high] = ends(ys);
  return { x: (left + right) / 2, y: (low + high) / 2, width: right - left, height: high - low };
}

/** The part of the map that holds every placed protein. */
export function mapExtent(points: Places): MapRegion | undefined {
  return boxOf(points, points.x.keys(), 0) ?? undefined;
}

/** A tenth of a group at each end may stand far from the rest; its part of the map is the others'. */
const STRAYS = 0.1;
/** Room around the group, and the least a group is shown in, as shares of the whole map. */
const ROOM = 1.5;
const LEAST = 0.06;

/** Where most of these proteins stand, with some of the map around them. */
export function regionOfRows(
  points: Places,
  rows: Iterable<number>,
  extent: MapRegion | undefined,
): MapRegion | undefined {
  const box = boxOf(points, rows, STRAYS);
  if (box === null || extent === undefined) return undefined;
  const least = LEAST * Math.max(extent.width, extent.height);
  return {
    ...box,
    width: Math.max(least, box.width * ROOM),
    height: Math.max(least, box.height * ROOM),
  };
}
