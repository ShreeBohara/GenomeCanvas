import { expect, type Locator, type Page } from "@playwright/test";
import { cameraOf, instancesDrawn } from "./helpers.js";
import type { BuiltRelease } from "./release.js";

/**
 * On a phone every placed protein is in sight, clear of everything that floats
 * over the map, and drawn as large as the room between those things allows.
 */
export async function expectPhoneMapFit(page: Page, canvas: Locator, release: BuiltRelease) {
  const tools = page.getByRole("button", { name: "Show every protein" });
  await expect(tools).toBeInViewport({ ratio: 1 });
  await expect.poll(() => instancesDrawn(canvas)).toBe(release.placedCount);
  const viewport = await canvas.boundingBox();
  if (!viewport) throw new Error("The phone map must be visible");
  const covers = await page.locator("[data-cover]").evaluateAll((elements) =>
    elements
      .filter((e) => (e as HTMLElement).checkVisibility())
      .map((e) => {
        const { left, right, top, bottom, width } = e.getBoundingClientRect();
        return { left, right, top, bottom, width };
      }),
  );
  const [cx, cy, zoom] = await cameraOf(canvas);
  // Allow enough clearance for the largest ordinary mark.
  const radius = 5;
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let clippedOrCovered = 0;
  for (const [row, x] of release.x.entries()) {
    const y = release.y[row];
    if (!Number.isFinite(x) || y === undefined || !Number.isFinite(y)) continue;
    // Project the actual release coordinates from the drawn camera and the CSS box.
    const sx = viewport.x + viewport.width / 2 + (x - cx) * zoom;
    const sy = viewport.y + viewport.height / 2 - (y - cy) * zoom;
    left = Math.min(left, sx);
    right = Math.max(right, sx);
    top = Math.min(top, sy);
    bottom = Math.max(bottom, sy);
    const clipped =
      sx - radius < viewport.x ||
      sx + radius > viewport.x + viewport.width ||
      sy - radius < viewport.y ||
      sy + radius > viewport.y + viewport.height;
    const covered = covers.some(
      (c) =>
        sx + radius >= c.left &&
        sx - radius <= c.right &&
        sy + radius >= c.top &&
        sy - radius <= c.bottom,
    );
    if (clipped || covered) clippedOrCovered++;
  }
  expect(clippedOrCovered).toBe(0);
  // The room between the bar and whatever reaches across the foot of the window.
  const across = covers.filter(({ width }) => width > viewport.width * 0.8);
  const from = Math.max(0, ...across.filter((c) => c.top < 100).map((c) => c.bottom));
  const to = Math.min(viewport.height, ...across.filter((c) => c.top >= 100).map((c) => c.top));
  expect(to - from).toBeGreaterThan(80);
  const filled = Math.max((bottom - top) / (to - from), (right - left) / viewport.width);
  expect(filled).toBeGreaterThanOrEqual(0.7);
}
