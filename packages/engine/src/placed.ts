/**
 * The instances the GPU draws are the rows that have a position, and only
 * those. A row with NaN coordinates is left out entirely: it is never uploaded,
 * never picked and never counted in the fit, so nothing can stand at the origin
 * or anywhere else for "unknown".
 */
export interface PlacedInstances {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly category: Uint8Array;
  /** The release row of each instance. */
  readonly rowOfInstance: Uint32Array;
  /** The instance of each release row, or -1 for a row without a position. */
  readonly instanceOfRow: Int32Array;
}

export function compactPlaced(
  x: Float32Array,
  y: Float32Array,
  category: Uint8Array,
): PlacedInstances {
  const n = x.length;
  if (y.length !== n || category.length !== n) {
    throw new Error("x, y and category must have one entry per row");
  }
  const instanceOfRow = new Int32Array(n).fill(-1);
  let placed = 0;
  for (let i = 0; i < n; i++) {
    const px = x[i] as number;
    const py = y[i] as number;
    if (Number.isNaN(px) !== Number.isNaN(py)) {
      throw new Error(`row ${i} has one coordinate and not the other`);
    }
    if (!Number.isNaN(px)) instanceOfRow[i] = placed++;
  }
  const out = {
    x: new Float32Array(placed),
    y: new Float32Array(placed),
    category: new Uint8Array(placed),
    rowOfInstance: new Uint32Array(placed),
    instanceOfRow,
  };
  for (let i = 0; i < n; i++) {
    const k = instanceOfRow[i] as number;
    if (k < 0) continue;
    out.x[k] = x[i] as number;
    out.y[k] = y[i] as number;
    out.category[k] = category[i] as number;
    out.rowOfInstance[k] = i;
  }
  return out;
}
