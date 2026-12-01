import { expect, type Locator, type Page } from "@playwright/test";
import { cameraOf } from "./helpers.js";
import type { BuiltRelease } from "./release.js";

export async function expectPhoneMapFit(page: Page, canvas: Locator, release: BuiltRelease) {
  const controls = page.getByRole("button", { name: "Show every protein" });
  await expect(controls).toBeInViewport({ ratio: 1 });
  await expect(canvas).toHaveAttribute("data-instances", String(release.placedCount));
  const viewport = await canvas.boundingBox();
  const toolbar = await controls.locator("..").boundingBox();
  if (!viewport || !toolbar) throw new Error("The phone map and its controls must be visible");
  const [cx, cy, zoom] = cameraOf(await canvas.getAttribute("data-camera"));
  // Allow enough clearance for the largest ordinary mark.
  const radius = 5;
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let clippedOrCovered = 0;
  for (const [row, x] of release.x.entries()) {
    const y = release.y[row];
    if (!Number.isFinite(x) || y === undefined || !Number.isFinite(y)) continue;
    // Project the actual release coordinates from the drawn camera and the CSS box.
    const sx = viewport.x + viewport.width / 2 + (x - cx) * zoom;
    const sy = viewport.y + viewport.height / 2 - (y - cy) * zoom;
    top = Math.min(top, sy);
    bottom = Math.max(bottom, sy);
    const clipped =
      sx - radius < viewport.x ||
      sx + radius > viewport.x + viewport.width ||
      sy - radius < viewport.y ||
      sy + radius > viewport.y + viewport.height;
    const covered =
      sx + radius >= toolbar.x &&
      sx - radius <= toolbar.x + toolbar.width &&
      sy + radius >= toolbar.y &&
      sy - radius <= toolbar.y + toolbar.height;
    if (clipped || covered) clippedOrCovered++;
  }
  expect(clippedOrCovered).toBe(0);
  expect(bottom - top).toBeGreaterThan(80);
  expect(bottom - top).toBeGreaterThanOrEqual(viewport.height * 0.7);
}
