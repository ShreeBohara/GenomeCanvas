import type { Locator, Page } from "@playwright/test";
import { cameraOf } from "./helpers.js";
import { type BuiltRelease, isPlacedRow } from "./release.js";

/** Where the map draws a protein now, in the window. */
export async function placeOf(canvas: Locator, from: BuiltRelease, row: number) {
  const [cx, cy, zoom] = await cameraOf(canvas);
  const box = await canvas.boundingBox();
  if (box === null) throw new Error("the canvas has no box");
  return {
    x: box.x + box.width / 2 + ((from.x[row] as number) - cx) * zoom,
    y: box.y + box.height / 2 - ((from.y[row] as number) - cy) * zoom,
  };
}

/**
 * The placed rows that no other dot lies on or touches at this zoom. Of two dots
 * that lie on each other the upper one is chosen, so aiming is tried on these.
 */
export function standingFree(from: BuiltRelease, zoom: number): number[] {
  const rows = from.proteins.flatMap((_, row) => (isPlacedRow(from, row) ? [row] : []));
  return rows.filter((row) =>
    rows.every(
      (other) =>
        other === row ||
        zoom *
          Math.hypot(
            (from.x[row] as number) - (from.x[other] as number),
            (from.y[row] as number) - (from.y[other] as number),
          ) >
          10,
    ),
  );
}

/** Every name on the map, whether it stands on another, and whether it covers the chosen dot. */
export function namesOnMap(page: Page) {
  return page.evaluate(() => {
    const shown = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="focus-pin"], .callout[data-shown="true"], .group-label:not([hidden])',
      ),
    ].map((e) => ({ text: e.textContent, box: e.getBoundingClientRect() }));
    const overlaps: string[] = [];
    shown.forEach((a, i) => {
      for (const b of shown.slice(i + 1))
        if (
          a.box.left < b.box.right - 0.5 &&
          b.box.left < a.box.right - 0.5 &&
          a.box.top < b.box.bottom - 0.5 &&
          b.box.top < a.box.bottom - 0.5
        )
          overlaps.push(`${a.text} on ${b.text}`);
    });
    return { names: shown.length, overlaps, shown };
  });
}
