/**
 * A uniform grid over the placed points, in map units, built once per set of
 * points. Picking under the pointer, choosing which proteins have room for a
 * shape and the comparison zoom ask about a small neighbourhood many times;
 * the grid answers from the few cells around it instead of every point.
 *
 * Every query gives exactly the answer of a scan over all points, ties
 * included: equal distances go to the lower instance, as in a scan in order.
 */
export interface PointIndex {
  readonly count: number;
  /** A point's position, as given. */
  x(i: number): number;
  y(i: number): number;
  /** Each instance within `radius` of (x, y), Euclidean, in no particular order. */
  forEachWithin(
    x: number,
    y: number,
    radius: number,
    visit: (instance: number, squaredDistance: number) => void,
  ): void;
  /** Each instance inside the rectangle, edges included, in no particular order. */
  forEachInRect(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    visit: (instance: number) => void,
  ): void;
  /**
   * The instance nearest (x, y) within `maxDistance`, Euclidean, among those
   * `accept` allows, or -1.
   */
  nearest(
    x: number,
    y: number,
    maxDistance: number,
    accept?: (instance: number) => boolean,
  ): number;
  /**
   * The `k` instances nearest (x, y) by the larger of the two axis distances,
   * nearest first, equal distances by instance; `skip` is left out.
   */
  nearestChebyshev(x: number, y: number, k: number, skip?: number): number[];
}

// About this many points per occupied cell on an even spread.
const PER_CELL = 2;
const MAX_CELLS_PER_AXIS = 2048;

export function indexPoints(xs: ArrayLike<number>, ys: ArrayLike<number>): PointIndex {
  const count = xs.length;
  // A point without a position is in no cell, so no query can ever return it.
  const finite = (i: number) => Number.isFinite(xs[i]) && Number.isFinite(ys[i]);
  let placed = 0;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < count; i++) {
    if (!finite(i)) continue;
    const x = xs[i] as number;
    const y = ys[i] as number;
    placed++;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (placed === 0) {
    minX = minY = 0;
    maxX = maxY = 1;
  }
  const spanX = Math.max(maxX - minX, 1e-9);
  const spanY = Math.max(maxY - minY, 1e-9);
  // Square cells, so a ring of cells bounds both distances the queries use.
  const cell = Math.max(Math.sqrt((spanX * spanY * PER_CELL) / Math.max(1, placed)), 1e-9);
  const columns = Math.min(MAX_CELLS_PER_AXIS, Math.floor(spanX / cell) + 1);
  const rows = Math.min(MAX_CELLS_PER_AXIS, Math.floor(spanY / cell) + 1);
  const size = Math.max(spanX / columns, spanY / rows, cell);

  const columnOf = (x: number) => Math.min(columns - 1, Math.max(0, Math.floor((x - minX) / size)));
  const rowOf = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor((y - minY) / size)));

  // Counting sort by cell; within a cell, points stay in ascending order.
  const starts = new Int32Array(columns * rows + 1);
  const cellOf = new Int32Array(count).fill(-1);
  for (let i = 0; i < count; i++) {
    if (!finite(i)) continue;
    const c = rowOf(ys[i] as number) * columns + columnOf(xs[i] as number);
    cellOf[i] = c;
    starts[c + 1] = (starts[c + 1] as number) + 1;
  }
  for (let c = 0; c < columns * rows; c++)
    starts[c + 1] = (starts[c + 1] as number) + (starts[c] as number);
  const fill = starts.slice(0, columns * rows);
  const order = new Int32Array(placed);
  for (let i = 0; i < count; i++) {
    const c = cellOf[i] as number;
    if (c < 0) continue;
    order[fill[c] as number] = i;
    fill[c] = (fill[c] as number) + 1;
  }

  function forEachInCells(
    c0: number,
    r0: number,
    c1: number,
    r1: number,
    visit: (instance: number) => void,
  ): void {
    for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++)
      for (let c = Math.max(0, c0); c <= Math.min(columns - 1, c1); c++) {
        const cellIndex = r * columns + c;
        const end = starts[cellIndex + 1] as number;
        for (let k = starts[cellIndex] as number; k < end; k++) visit(order[k] as number);
      }
  }

  /** Visit the cells exactly `ring` steps away from (c, r) in the larger axis. */
  function forEachInRing(
    c: number,
    r: number,
    ring: number,
    visit: (instance: number) => void,
  ): void {
    if (ring === 0) {
      forEachInCells(c, r, c, r, visit);
      return;
    }
    forEachInCells(c - ring, r - ring, c + ring, r - ring, visit);
    forEachInCells(c - ring, r + ring, c + ring, r + ring, visit);
    forEachInCells(c - ring, r - ring + 1, c - ring, r + ring - 1, visit);
    forEachInCells(c + ring, r - ring + 1, c + ring, r + ring - 1, visit);
  }

  const maxRing = Math.max(columns, rows);

  return {
    count,
    x: (i) => xs[i] as number,
    y: (i) => ys[i] as number,
    forEachWithin(x, y, radius, visit) {
      if (!(radius >= 0)) return;
      const limit = radius * radius;
      forEachInCells(
        columnOf(x - radius),
        rowOf(y - radius),
        columnOf(x + radius),
        rowOf(y + radius),
        (i) => {
          const dx = (xs[i] as number) - x;
          const dy = (ys[i] as number) - y;
          const d = dx * dx + dy * dy;
          if (d <= limit) visit(i, d);
        },
      );
    },
    forEachInRect(x0, y0, x1, y1, visit) {
      if (!(x0 <= x1 && y0 <= y1)) return;
      forEachInCells(columnOf(x0), rowOf(y0), columnOf(x1), rowOf(y1), (i) => {
        const x = xs[i] as number;
        const y = ys[i] as number;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) visit(i);
      });
    },
    nearest(x, y, maxDistance, accept) {
      let best = -1;
      let bestSquared = maxDistance * maxDistance;
      if (!(maxDistance >= 0) || placed === 0 || !Number.isFinite(x + y)) return -1;
      const c = columnOf(x);
      const r = rowOf(y);
      for (let ring = 0; ring <= maxRing; ring++) {
        // Every point in this ring is at least (ring - 1) cells away from (x, y).
        const floor = Math.max(0, ring - 1) * size;
        if (floor * floor > bestSquared) break;
        forEachInRing(c, r, ring, (i) => {
          if (accept !== undefined && !accept(i)) return;
          const dx = (xs[i] as number) - x;
          const dy = (ys[i] as number) - y;
          const d = dx * dx + dy * dy;
          if (d < bestSquared || (d === bestSquared && (best === -1 || i < best))) {
            best = i;
            bestSquared = d;
          }
        });
      }
      return best;
    },
    nearestChebyshev(x, y, k, skip = -1) {
      const found: { i: number; d: number }[] = [];
      if (k <= 0 || placed === 0 || !Number.isFinite(x + y)) return [];
      const c = columnOf(x);
      const r = rowOf(y);
      for (let ring = 0; ring <= maxRing; ring++) {
        const floor = Math.max(0, ring - 1) * size;
        if (found.length >= k && floor > (found[k - 1] as { d: number }).d) break;
        forEachInRing(c, r, ring, (i) => {
          if (i === skip) return;
          const d = Math.max(Math.abs((xs[i] as number) - x), Math.abs((ys[i] as number) - y));
          found.push({ i, d });
        });
        found.sort((a, b) => a.d - b.d || a.i - b.i);
        if (found.length > k) found.length = k;
      }
      return found.map(({ i }) => i);
    },
  };
}
