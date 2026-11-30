/** A label that would like a place on the map, in screen pixels, centred on (x, y). */
export interface LabelCandidate {
  readonly key: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PlacedLabel {
  readonly key: number;
  /** Top left corner, in CSS pixels from the canvas's top left. */
  readonly left: number;
  readonly top: number;
}

/** The part of the screen labels may use, in CSS pixels. */
export interface LabelArea {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Greedy placement, in the order given (the caller passes largest groups
 * first): a label is placed unless it would leave `area` or overlap a label
 * already placed or a `reserved` box (a focused protein, say), with `gap`
 * pixels to spare. Deterministic and pure, so
 * the same view always shows the same labels. Collision-managed protein labels
 * are Phase 3's; this is for a few hundred group names at most.
 */
export function placeLabels(
  candidates: readonly LabelCandidate[],
  area: LabelArea,
  reserved: readonly LabelArea[] = [],
  gap = 4,
): PlacedLabel[] {
  const placed: { l: number; t: number; r: number; b: number; key: number }[] = reserved.map(
    (box) => ({ l: box.left, t: box.top, r: box.right, b: box.bottom, key: -1 }),
  );
  for (const c of candidates) {
    const l = c.x - c.width / 2;
    const t = c.y - c.height / 2;
    const r = l + c.width;
    const b = t + c.height;
    if (l < area.left || t < area.top || r > area.right || b > area.bottom) continue;
    const overlaps = placed.some(
      (p) => l < p.r + gap && r + gap > p.l && t < p.b + gap && b + gap > p.t,
    );
    if (!overlaps) placed.push({ l, t, r, b, key: c.key });
  }
  return placed.filter((p) => p.key >= 0).map((p) => ({ key: p.key, left: p.l, top: p.t }));
}
