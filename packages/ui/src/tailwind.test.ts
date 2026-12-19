// Tailwind's theme reads the tokens: each kind of token gives utilities that
// resolve to the token itself, so markup styled with utilities follows the
// tokens as the hand-written stylesheets do. The test sits here, outside the
// app, because the app's Tailwind build scans the app's files for class names
// and would ship every utility this test names.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const tailwindRoot = dirname(require.resolve("tailwindcss/package.json"));
const tokenSheet = fileURLToPath(new URL("./tailwind.css", import.meta.url));

async function utilities(candidates: readonly string[]): Promise<string> {
  const compiler = await compile(
    `@import "tailwindcss/theme.css" layer(theme);
     @import "tailwindcss/utilities.css" layer(utilities);
     @import "${tokenSheet}";`,
    {
      base: dirname(tokenSheet),
      loadStylesheet: async (id, base) => {
        const path = id.startsWith("tailwindcss/")
          ? resolve(tailwindRoot, id.slice("tailwindcss/".length))
          : resolve(base, id);
        return { path, base: dirname(path), content: await readFile(path, "utf8") };
      },
    },
  );
  return compiler.build([...candidates]);
}

/** One utility for each kind of token, and the token it must read. */
const READS: readonly (readonly [utility: string, token: string])[] = [
  ["font-sans", "--gc-font-sans"],
  ["font-condensed", "--gc-font-condensed"],
  ["font-mono", "--gc-font-mono"],
  ["font-serif", "--gc-font-serif"],
  ["font-semibold", "--gc-weight-strong"],
  ["text-sm", "--gc-text-sm"],
  ["leading-snug", "--gc-leading-snug"],
  ["p-4", "--gc-space-1"],
  ["rounded-panel", "--gc-radius-panel"],
  ["shadow-panel", "--gc-elevation-panel"],
  ["bg-canvas", "--gc-bg"],
  ["bg-surface-selected", "--gc-surface-selected"],
  ["text-muted", "--gc-text-muted"],
  ["bg-accent", "--gc-accent"],
  ["ease-standard", "--gc-ease"],
  ["duration-fast", "--gc-duration-fast"],
  ["z-bar", "--gc-layer-bar"],
];

describe("Tailwind's theme", () => {
  it("gives each kind of token a utility that reads the token", async () => {
    const css = await utilities(READS.map(([utility]) => utility));
    for (const [utility, token] of READS) {
      const start = css.indexOf(`.${utility} {`);
      expect(start, `${utility} is generated`).toBeGreaterThanOrEqual(0);
      expect(css.slice(start, css.indexOf("}", start)), utility).toContain(`var(${token})`);
    }
  });
});
