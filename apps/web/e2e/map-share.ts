import type { Page } from "@playwright/test";

/**
 * The share of the window a reader could point at the map through: a grid of
 * places, each asked what is on top there. Names drawn on the map are the map.
 * It asks the browser and not the app, so a panel the app forgot to count shows.
 */
export function mapShare(page: Page): Promise<number> {
  return page.evaluate(async () => {
    // A panel that has just opened lets clicks through, and would count as map.
    await Promise.all(document.getAnimations().map((animation) => animation.finished));
    const step = 5;
    let on = 0;
    let all = 0;
    for (let y = 2; y < innerHeight; y += step) {
      for (let x = 2; x < innerWidth; x += step) {
        all++;
        const top = document.elementFromPoint(x, y);
        if (top?.closest(".map-surface, .group-label, .callout, [data-testid=focus-pin]")) on++;
      }
    }
    return on / all;
  });
}

export const SIZES = [
  [360, 640],
  [375, 812],
  [768, 1024],
  [1440, 900],
  [2560, 1440],
] as const;
