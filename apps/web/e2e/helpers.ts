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
  // Wait for the first frame with points on it. Drawn in software on a busy
  // computer, that is the longest single wait of any test.
  await expect.poll(() => instancesDrawn(canvas), { timeout: 60_000 }).toBeGreaterThan(0);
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

/**
 * Every distinct camera the canvas reports from now until it has been still for
 * `stillMs` (or `maxMs` has passed). Started before a command, it shows whether
 * the camera moved through the frames in between or jumped.
 */
export async function startRecordingCameras(
  page: Page,
  stillMs = 600,
  maxMs = 8_000,
): Promise<void> {
  await page.evaluate(
    ([still, max]) => {
      const seen: string[] = [];
      const record = window as unknown as { cameras: string[]; camerasDone: boolean };
      record.cameras = seen;
      record.camerasDone = false;
      const begun = performance.now();
      let changed = begun;
      const sample = () => {
        const node = document.querySelector(".map-drawing canvas") as
          | (HTMLCanvasElement & { mapState?: () => { camera: readonly number[] } })
          | null;
        const camera = node?.mapState?.().camera.join(",") ?? "";
        const now = performance.now();
        if (seen.at(-1) !== camera) {
          seen.push(camera);
          changed = now;
        }
        const settled = seen.length > 1 && now - changed > (still as number);
        if (settled || now - begun > (max as number)) record.camerasDone = true;
        else requestAnimationFrame(sample);
      };
      // The camera now, before the command: a jump can land before the next frame.
      sample();
    },
    [stillMs, maxMs],
  );
}

export async function recordedCameras(page: Page): Promise<string[]> {
  await page.waitForFunction(
    () => (window as unknown as { camerasDone: boolean }).camerasDone,
    null,
    {
      timeout: 15_000,
    },
  );
  return page.evaluate(() => (window as unknown as { cameras: string[] }).cameras);
}
