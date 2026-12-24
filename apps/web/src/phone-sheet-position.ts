// Where the phone sheet may rest, and the heights those resting places have in
// a container of a given height. Kept apart from the component so the snapping
// can be tested without a browser.

export type SheetPosition = "peek" | "half" | "full";

export const SHEET_POSITIONS: readonly SheetPosition[] = ["peek", "half", "full"];

/** The peek shows the sheet's title over its handle, and keeps the map 80% of a 360 × 640 phone. */
const PEEK_PX = 80;
/** A taller phone can spare a second line for a long name and still keep its map 80%. */
const TALL_PEEK_PX = 98;
export const TALL_PHONE = 740;
/** Full height leaves the command bar and its gutters in sight above the sheet. */
const FULL_INSET_PX = 72;

/** How high the peek stands for what the sheet has at its top. */
export function peekFor(head: number, container: number): number {
  return container < TALL_PHONE ? PEEK_PX : Math.min(TALL_PEEK_PX, Math.max(PEEK_PX, head));
}

/** The same, for a sheet on screen. */
export function peekHeight(sheet: HTMLElement | null, container: number): number {
  return peekFor(sheet?.querySelector<HTMLElement>(".sheet-head")?.offsetHeight ?? 0, container);
}

export function sheetHeight(
  position: SheetPosition,
  container: number,
  resting: number = PEEK_PX,
): number {
  const peek = Math.min(resting, container);
  const full = Math.max(peek, container - FULL_INSET_PX);
  const half = Math.min(full, Math.max(peek, Math.round(container / 2)));
  if (position === "peek") return peek;
  return position === "half" ? half : full;
}

/** The resting place nearest to where a drag let go. */
export function nearestPosition(height: number, container: number): SheetPosition {
  let best: SheetPosition = "peek";
  for (const position of SHEET_POSITIONS) {
    if (
      Math.abs(sheetHeight(position, container) - height) <
      Math.abs(sheetHeight(best, container) - height)
    )
      best = position;
  }
  return best;
}

/** One resting place up (+1) or down (-1), stopping at the ends. */
export function steppedPosition(position: SheetPosition, step: 1 | -1): SheetPosition {
  const index = SHEET_POSITIONS.indexOf(position) + step;
  return SHEET_POSITIONS[Math.min(SHEET_POSITIONS.length - 1, Math.max(0, index))] ?? position;
}

/** What a tap or Enter on the handle does: up one place, and from full back to the peek. */
export function cycledPosition(position: SheetPosition): SheetPosition {
  return position === "full" ? "peek" : steppedPosition(position, 1);
}
