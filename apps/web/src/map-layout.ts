// How much of the window the controls over the map may cover, and what a panel
// gives up to stay inside that. Pure, so the rule is tested without a browser.

/** Controls and panels cover at most a fifth of the window (decision 18); this leaves a margin. */
export const MOST_COVERED = 0.197;
/** At this width and below, a selected protein opens in the sheet and the roles are a strip. */
export const PHONE_WIDTH = 720;

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Extent {
  readonly width: number;
  readonly height: number;
}

const area = ({ width, height }: Extent) => width * height;

/** The key to roles is open while the window can spare it, and closed otherwise. */
export function keyFits(window: Extent, key: Extent, others: readonly Extent[]): boolean {
  const covered = area(key) + others.reduce((sum, extent) => sum + area(extent), 0);
  return covered <= area(window) * MOST_COVERED;
}

/**
 * The tallest a panel of `width` may be: what the other controls leave of the
 * share, and never more than the room it has.
 */
export function tallestPanel(
  window: Extent,
  width: number,
  room: number,
  others: readonly Extent[],
): number {
  const left = area(window) * MOST_COVERED - others.reduce((sum, extent) => sum + area(extent), 0);
  return Math.max(0, Math.floor(Math.min(room, left / width)));
}

export function inside(boxes: readonly Box[], x: number, y: number): boolean {
  for (const box of boxes)
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return true;
  return false;
}

export function overlap(a: Box, b: Box, gap = 0): boolean {
  return (
    a.left < b.right + gap &&
    a.right + gap > b.left &&
    a.top < b.bottom + gap &&
    a.bottom + gap > b.top
  );
}
