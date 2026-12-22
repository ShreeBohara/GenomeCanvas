// A protein's ten closest by sequence and the ten dots nearest to it are two
// lists, and the map keeps only some of the first in the second. This counts
// them for one protein, so the panel can say which it is.
import type { Points } from "@genomecanvas/query";

/** The rows of the `count` dots nearest a protein's own, nearest first; null when it has none. */
export function nearestDots(
  points: Pick<Points, "x" | "y">,
  row: number,
  count: number,
): number[] | null {
  const { x, y } = points;
  const cx = x[row];
  const cy = y[row];
  if (cx === undefined || cy === undefined || Number.isNaN(cx)) return null;
  const nearest: { row: number; d: number }[] = [];
  for (let other = 0; other < x.length; other++) {
    if (other === row) continue;
    const dx = (x[other] as number) - cx;
    const dy = (y[other] as number) - cy;
    const d = dx * dx + dy * dy;
    // A protein without a position is NaN away, which is never nearer.
    if (!(d < (nearest.length < count ? Infinity : (nearest.at(-1)?.d ?? 0)))) continue;
    const at = nearest.findIndex((n) => d < n.d);
    nearest.splice(at < 0 ? nearest.length : at, 0, { row: other, d });
    if (nearest.length > count) nearest.pop();
  }
  return nearest.map((n) => n.row);
}

const LISTED = 3;

/**
 * How many of a protein's closest by sequence are also among as many of its
 * nearest dots, in words; the few that are, by name.
 */
export function nearnessNote(
  points: Pick<Points, "x" | "y">,
  row: number,
  closest: readonly number[],
  nameOf: (row: number) => string,
): string | null {
  const total = closest.length;
  const dots = nearestDots(points, row, total);
  if (dots === null || total === 0) return null;
  const near = closest.filter((other) => dots.includes(other));
  const where = `among its ${total} nearest dots on the map`;
  if (near.length === 0) return `None of these ${total} is ${where}.`;
  if (near.length === total) return `All ${total} are also ${where}.`;
  const names =
    near.length > LISTED
      ? ""
      : `: ${near
          .map(nameOf)
          .join(", ")
          .replace(/, ([^,]*)$/, " and $1")}`;
  return `${near.length} of these ${total} ${near.length === 1 ? "is" : "are"} ${where}${names}.`;
}
