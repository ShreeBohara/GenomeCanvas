// Shared by the browser tests: open the map, read the camera, run the audit.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, type Locator, type Page } from "@playwright/test";

const require = createRequire(import.meta.url);

export async function openAtlas(page: Page, path = "/"): Promise<Locator> {
  await page.goto(path);
  const canvas = page
    .getByRole("application", { name: /^Map of [\d,]+ proteins/ })
    .locator("canvas");
  // The canvas records each frame it draws; wait for the first.
  await expect(canvas).toHaveAttribute("data-instances", /\d+/);
  return canvas;
}

export function cameraOf(value: string | null): [number, number, number] {
  const parts = (value ?? "").split(",").map(Number);
  expect(parts).toHaveLength(3);
  return parts as [number, number, number];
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
        const camera = document.querySelector("canvas")?.dataset.camera ?? "";
        const now = performance.now();
        if (seen.at(-1) !== camera) {
          seen.push(camera);
          changed = now;
        }
        const settled = seen.length > 1 && now - changed > (still as number);
        if (settled || now - begun > (max as number)) record.camerasDone = true;
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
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
