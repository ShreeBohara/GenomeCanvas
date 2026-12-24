// Shared by the browser tests: open the map, read the camera, run the audit.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, type Locator, type Page } from "@playwright/test";
import { instancesDrawn } from "./map-state.js";

export { cameraOf, instancesDrawn, mapState, settled, startedState } from "./map-state.js";

const require = createRequire(import.meta.url);

export async function openAtlas(page: Page, path = "/"): Promise<Locator> {
  await page.goto(path);
  const canvas = page
    .getByRole("application", { name: /^Map of [\d,]+ proteins/ })
    .locator("canvas");
  // Wait for the first frame with points on it.
  await expect.poll(() => instancesDrawn(canvas)).toBeGreaterThan(0);
  return canvas;
}

/** Opens what the map is, how it was made and what it leaves out. */
export async function openAbout(page: Page): Promise<void> {
  await page.getByRole("button", { name: "About this map" }).click();
  await expect(page.getByTestId("what-this-is")).toBeVisible();
}

export async function axeViolations(page: Page) {
  await page.addScriptTag({
    content: readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"),
  });
  return page.evaluate(async () => {
    const axe = (
      window as unknown as {
        axe: {
          run: (
            context: Document,
          ) => Promise<{ violations: { id: string; help: string; nodes: unknown[] }[] }>;
        };
      }
    ).axe;
    const result = await axe.run(document);
    return result.violations.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.length }));
  });
}
