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
  /** Half its size where it is drawn as an outline and not as a dot. */
  readonly outline?: number;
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
/** On a narrow map the columns would reach its edges, so "far off" begins sooner. */
const NEAR_SHARE = 0.3;
/** Far-off proteins this close to one another share a column of their own. */
const TOGETHER = 90;
const ELBOW = 14;
const RING = 8;
/** How far from its middle a protein's leader line ends: at its ring, or around its outline. */
const reachOf = ({ outline = 0 }: CalloutTarget) => Math.max(RING, outline);
/** What the chosen protein's own dot and ring take. */
const CENTRE = 12;
/** Lines above and below its dot that a name left over from the columns may stand on. */
const NEARBY_LINES = [0, -1, 1, -2, 2, -3, 3];

type Side = Callout["side"];
type Place = { readonly x: number; readonly y: number };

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

/** A name with its near edge at `edge`, centred on `y`, and the line from it to its dot. */
function callout(side: Side, edge: number, y: number, target: CalloutTarget): Callout {
  const sign = side === "left" ? -1 : 1;
  const elbow: [number, number] = [edge - sign * ELBOW, y];
  const away = Math.hypot(elbow[0] - target.x, elbow[1] - target.y) || 1;
  const ring: [number, number] = [
    target.x + ((elbow[0] - target.x) * reachOf(target)) / away,
    target.y + ((elbow[1] - target.y) * reachOf(target)) / away,
  ];
  return {
    key: target.key,
    side,
    box: {
      left: side === "left" ? edge - target.width : edge,
      right: side === "left" ? edge : edge + target.width,
      top: y - CALLOUT_LINE / 2,
      bottom: y + CALLOUT_LINE / 2,
    },
    line: [[edge - sign * 3, y], elbow, ring],
  };
}

/** One column of names, its near edge at `edge`, in the order of their dots. */
function column(side: Side, edge: number, targets: readonly CalloutTarget[], area: Box): Callout[] {
  const shown = [...targets]
    .sort((a, b) => a.y - b.y || a.x - b.x || a.key - b.key)
    .slice(0, Math.max(0, Math.floor((area.bottom - area.top) / CALLOUT_LINE)));
  const lines = spread(
    shown.map((t) => t.y),
    area.top,
    area.bottom,
  );
  return shown.map((target, i) => callout(side, edge, lines[i] ?? target.y, target));
}

const widest = (targets: readonly CalloutTarget[]) =>
  targets.reduce((most, t) => Math.max(most, t.width), 0);

const round = ({ x, y }: Place, r: number): Box => ({
  left: x - r,
  right: x + r,
  top: y - r,
  bottom: y + r,
});

/** Whether a leader line passes through a box. */
function crosses(line: Callout["line"], box: Box): boolean {
  return line.some(([x0, y0], i) => {
    const next = line[i + 1];
    if (next === undefined) return false;
    // The part of the segment inside the box on both axes, as shares of its length.
    let from = 0;
    let to = 1;
    for (const [start, end, low, high] of [
      [x0, next[0], box.left, box.right],
      [y0, next[1], box.top, box.bottom],
    ] as const) {
      const step = end - start;
      if (step === 0) {
        if (start <= low || start >= high) return false;
        continue;
      }
      const a = (low - start) / step;
      const b = (high - start) / step;
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
    }
    return from < to;
  });
}

/**
 * Places for the names of `targets` around a protein drawn at `centre`. Those
 * near it stand in a column on either side; those far off stand beside their
 * own dots, so no line crosses the map; one that neither suits looks for a
 * place of its own. A name never covers a dot it could be read as naming, nor
 * anything in `taken`: panels, words and the chosen protein's own label. Where
 * proteins are drawn as outlines a name keeps off all of them, and its line
 * crosses another's only when it has no other way. Names that find no room are
 * left out: the panel lists all of them.
 */
export function placeCallouts(
  centre: Place,
  targets: readonly CalloutTarget[],
  area: Box,
  taken: readonly Box[] = [],
): Callout[] {
  const dots = [round(centre, CENTRE), ...targets.map((t) => round(t, reachOf(t)))];
  const outlines = targets.filter((t) => t.outline !== undefined);
  const byKey = new Map(targets.map((t) => [t.key, t]));
  const free = (
    { key, side, box, line }: Callout,
    placed: readonly Callout[],
    acrossOutlines: boolean,
  ) => {
    const dot = byKey.get(key);
    const elbow = line[1];
    if (dot === undefined || elbow === undefined) return false;
    return (
      box.left >= area.left &&
      box.right <= area.right &&
      box.top >= area.top &&
      box.bottom <= area.bottom &&
      // A line that sets off away from its dot has to turn back on itself.
      (side === "left" ? elbow[0] <= dot.x : elbow[0] >= dot.x) &&
      !dots.some((other) => overlap(box, other)) &&
      !taken.some((other) => overlap(box, other) || crosses(line, other)) &&
      (acrossOutlines ||
        !outlines.some((other) => other !== dot && crosses(line, round(other, reachOf(other))))) &&
      !placed.some(
        (other) => overlap(box, other.box) || crosses(line, other.box) || crosses(other.line, box),
      )
    );
  };
  let placed: readonly Callout[] = [];
  /** Adds the names of whichever arrangement finds room for the most, the first on a tie. */
  const putBest = (arrangements: readonly (readonly Callout[])[], acrossOutlines = false) => {
    let best = placed;
    for (const callouts of arrangements) {
      const tried = [...placed];
      for (const each of callouts) if (free(each, tried, acrossOutlines)) tried.push(each);
      if (tried.length > best.length) best = tried;
    }
    placed = best;
  };

  const reachOfNear = Math.min(NEAR, (area.right - area.left) * NEAR_SHARE);
  const isNear = (t: CalloutTarget) => Math.hypot(t.x - centre.x, t.y - centre.y) <= reachOfNear;
  const near = targets.filter(isNear);
  for (const side of ["left", "right"] as const) {
    const names = near.filter((t) => (side === "left" ? t.x < centre.x : t.x >= centre.x));
    const columnOn = (on: Side) => {
      const sign = on === "left" ? -1 : 1;
      const reach = Math.max(
        REACH,
        ...names.map((t) => (t.x - centre.x) * sign + ELBOW + reachOf(t)),
      );
      const edge =
        on === "left"
          ? Math.max(centre.x - reach, area.left + widest(names))
          : Math.min(centre.x + reach, area.right - widest(names));
      return column(on, edge, names, area);
    };
    // Beside the edge of the map the names stand on the other side of their dots.
    putBest([columnOn(side), columnOn(side === "left" ? "right" : "left")]);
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
    const right = Math.max(...group.map((t) => t.x + reachOf(t))) + ELBOW + RING;
    const left = Math.min(...group.map((t) => t.x - reachOf(t))) - ELBOW - RING;
    putBest([column("right", right, group, area), column("left", left, group, area)]);
  }

  for (const acrossOutlines of outlines.length === 0 ? [false] : [false, true])
    for (const target of targets) {
      if (placed.some(({ key }) => key === target.key)) continue;
      putBest(
        NEARBY_LINES.flatMap((lines) =>
          (["right", "left"] as const).map((side) => {
            const edge = target.x + (side === "left" ? -1 : 1) * (ELBOW + RING + reachOf(target));
            return [callout(side, edge, target.y + lines * CALLOUT_LINE, target)];
          }),
        ),
        acrossOutlines,
      );
    }
  return [...placed];
}
