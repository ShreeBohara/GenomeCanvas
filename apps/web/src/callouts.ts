// Where the names of a chosen protein's closest proteins stand on the map
// (decision 18): in ordered columns either side of it, one name to a line, each
// with a line to its own dot. Pure, so the order and the spacing are tested
// without a browser.
import { type Box, overlap } from "./map-layout.js";

export interface CalloutTarget {
  readonly key: number;
  /** Where its dot is drawn, in CSS pixels. */
  readonly x: number;
  readonly y: number;
  /** The width of its name as drawn. */
  readonly width: number;
}

export interface Callout {
  readonly key: number;
  readonly side: "left" | "right";
  readonly box: Box;
  /** The leader line, from the name to the edge of the dot's ring. */
  readonly line: readonly (readonly [x: number, y: number])[];
}

export const CALLOUT_LINE = 20;
/** Names stand at least this far from the chosen protein, clear of the dots around it. */
const REACH = 76;
/** Beyond this a protein is far off, and its name stands beside it and not in the columns. */
const NEAR = 180;
/** Far-off proteins this close to one another share a column of their own. */
const TOGETHER = 90;
const ELBOW = 14;
const RING = 8;

/** Line centres nearest to `wanted`, in order, at least a line apart and within the area. */
function spread(wanted: readonly number[], top: number, bottom: number): number[] {
  const half = CALLOUT_LINE / 2;
  const lines: number[] = [];
  for (const y of wanted) lines.push(Math.max(y, (lines.at(-1) ?? -Infinity) + CALLOUT_LINE));
  // Names pushed down by those above are moved back up together, so the column stays centred.
  const pushed = lines.reduce((sum, y, i) => sum + y - (wanted[i] ?? y), 0) / (lines.length || 1);
  const first = (lines[0] ?? 0) - pushed;
  const last = (lines.at(-1) ?? 0) - pushed;
  const shift =
    first < top + half ? top + half - first : last > bottom - half ? bottom - half - last : 0;
  return lines.map((y) => y - pushed + shift);
}

/** One column of names, its near edge at `edge`, with a line from each to its dot. */
function column(
  side: "left" | "right",
  edge: number,
  targets: readonly CalloutTarget[],
  area: Box,
): Callout[] {
  const sign = side === "left" ? -1 : 1;
  const shown = [...targets]
    .sort((a, b) => a.y - b.y || a.x - b.x || a.key - b.key)
    .slice(0, Math.max(0, Math.floor((area.bottom - area.top) / CALLOUT_LINE)));
  const lines = spread(
    shown.map((t) => t.y),
    area.top,
    area.bottom,
  );
  return shown.map((target, i) => {
    const y = lines[i] ?? target.y;
    const box = {
      left: side === "left" ? edge - target.width : edge,
      right: side === "left" ? edge : edge + target.width,
      top: y - CALLOUT_LINE / 2,
      bottom: y + CALLOUT_LINE / 2,
    };
    const elbow: [number, number] = [edge - sign * ELBOW, y];
    const away = Math.hypot(elbow[0] - target.x, elbow[1] - target.y) || 1;
    const ring: [number, number] = [
      target.x + ((elbow[0] - target.x) * RING) / away,
      target.y + ((elbow[1] - target.y) * RING) / away,
    ];
    return { key: target.key, side, box, line: [[edge - sign * 3, y], elbow, ring] };
  });
}

const widest = (targets: readonly CalloutTarget[]) =>
  targets.reduce((most, t) => Math.max(most, t.width), 0);

/**
 * Places for the names of `targets` around a protein drawn at `centre`. Those
 * near it stand in a column on either side; those far off stand beside their
 * own dots, so no line crosses the map. Names that find no room, or would stand
 * on a panel in `taken`, are left out: the panel lists all of them.
 */
export function placeCallouts(
  centre: { readonly x: number; readonly y: number },
  targets: readonly CalloutTarget[],
  area: Box,
  taken: readonly Box[] = [],
): Callout[] {
  const placed: Callout[] = [];
  const free = (callout: Callout) =>
    callout.box.left >= area.left &&
    callout.box.right <= area.right &&
    callout.box.top >= area.top &&
    callout.box.bottom <= area.bottom &&
    ![...taken, ...placed.map((other) => other.box)].some((box) => overlap(callout.box, box));
  const isNear = (t: CalloutTarget) => Math.hypot(t.x - centre.x, t.y - centre.y) <= NEAR;

  const near = targets.filter(isNear);
  for (const side of ["left", "right"] as const) {
    const names = near.filter((t) => (side === "left" ? t.x < centre.x : t.x >= centre.x));
    const sign = side === "left" ? -1 : 1;
    const reach = Math.max(REACH, ...names.map((t) => (t.x - centre.x) * sign + ELBOW + RING));
    const edge =
      side === "left"
        ? Math.max(centre.x - reach, area.left + widest(names))
        : Math.min(centre.x + reach, area.right - widest(names));
    placed.push(...column(side, edge, names, area).filter(free));
  }

  const groups: CalloutTarget[][] = [];
  for (const target of targets) {
    if (isNear(target)) continue;
    const group = groups.find(([first]) =>
      first === undefined ? false : Math.hypot(first.x - target.x, first.y - target.y) <= TOGETHER,
    );
    if (group === undefined) groups.push([target]);
    else group.push(target);
  }
  for (const group of groups) {
    const right = Math.max(...group.map((t) => t.x)) + ELBOW + 2 * RING;
    const left = Math.min(...group.map((t) => t.x)) - ELBOW - 2 * RING;
    const onRight = column("right", right, group, area).filter(free);
    const onLeft = column("left", left, group, area).filter(free);
    placed.push(...(onLeft.length > onRight.length ? onLeft : onRight));
  }
  return placed;
}
