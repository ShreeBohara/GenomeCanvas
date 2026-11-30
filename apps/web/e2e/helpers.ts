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
