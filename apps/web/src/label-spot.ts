// Where a label stands beside the protein it names. Pure, so that what it keeps
// clear of is tested without a browser.
import { type Box, type Extent, overlap } from "./map-layout.js";

export interface Spot {
  readonly box: Box;
  readonly side: "left" | "right" | "above" | "below";
}

/** A square of `r` either side of a place. */
export function around(x: number, y: number, r: number): Box {
  return { left: x - r, right: x + r, top: y - r, bottom: y + r };
}

/** The smallest box that holds both. */
export function both(a: Box, b: Box): Box {
  return {
    left: Math.min(a.left, b.left),
    right: Math.max(a.right, b.right),
    top: Math.min(a.top, b.top),
    bottom: Math.max(a.bottom, b.bottom),
  };
}

/**
 * The first place beside `mark` that is on screen and clear of everything, or
 * else clear of `kept` at least, or else the first. `kept` holds what a label
 * must not cover, and `wanted` what it had better not.
 */
export function labelSpot(
  mark: Box,
  { width, height }: Extent,
  screen: Extent,
  kept: readonly Box[],
  wanted: readonly Box[] = [],
  prefer: "left" | "right" = "right",
): Spot {
  const x = (mark.left + mark.right) / 2;
  const y = (mark.top + mark.bottom) / 2;
  const at = (side: Spot["side"], left: number, top: number): Spot => ({
    side,
    box: { left, top, right: left + width, bottom: top + height },
  });
  const right = (top: number) => at("right", mark.right, top);
  const left = (top: number) => at("left", mark.left - width, top);
  const level = y - height / 2;
  const sides = prefer === "right" ? [right, left] : [left, right];
  const spots = [
    ...sides.map((side) => side(level)),
    at("above", x - width / 2, mark.top - height),
    at("below", x - width / 2, mark.bottom),
    ...sides.flatMap((side) => [side(mark.top - height), side(mark.bottom)]),
  ];
  const onScreen = spots.filter(
    ({ box }) =>
      box.left >= 0 && box.top >= 0 && box.right <= screen.width && box.bottom <= screen.height,
  );
  const clear = (boxes: readonly Box[]) =>
    onScreen.find(({ box }) => !boxes.some((other) => overlap(box, other)));
  return (
    clear([...kept, ...wanted]) ??
    clear(kept) ??
    onScreen[0] ??
    // A label too large for the screen still starts beside its protein.
    right(level)
  );
}
