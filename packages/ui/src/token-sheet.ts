// Reads tokens.css as text, so tests can check the values a browser would use.

export interface TokenSheet {
  /** Tokens that do not change with the theme: type, spacing, motion, layers. */
  readonly base: Readonly<Record<string, string>>;
  readonly light: Readonly<Record<string, string>>;
  /** Dark as set by data-theme="dark". */
  readonly dark: Readonly<Record<string, string>>;
  /** Dark as the system preference applies it. */
  readonly darkPreferred: Readonly<Record<string, string>>;
  /** What prefers-reduced-motion overrides. */
  readonly reducedMotion: Readonly<Record<string, string>>;
}

function declarations(body: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/(--gc-[\w-]+)\s*:\s*([^;]+);/g)) {
    if (name !== undefined && value !== undefined) found[name] = value.replace(/\s+/g, " ").trim();
  }
  return found;
}

function block(css: string, pattern: RegExp, what: string): Record<string, string> {
  const match = pattern.exec(css);
  if (match?.[1] === undefined) throw new Error(`tokens.css has no ${what} block`);
  return declarations(match[1]);
}

/**
 * The sheet without its comments, read in one pass: a pattern that looks ahead for
 * the end of each comment slows with the square of the length of a sheet that
 * opens many and closes none. As in a browser, one left open runs to the end.
 */
export function withoutComments(css: string): string {
  const kept: string[] = [];
  let from = 0;
  while (from < css.length) {
    const open = css.indexOf("/*", from);
    if (open < 0) {
      kept.push(css.slice(from));
      break;
    }
    kept.push(css.slice(from, open));
    const close = css.indexOf("*/", open + 2);
    from = close < 0 ? css.length : close + 2;
  }
  return kept.join("");
}

export function readTokenSheet(css: string): TokenSheet {
  const source = withoutComments(css);
  return {
    base: block(source, /(?:^|\})\s*:root\s*\{([^}]*)\}/, "theme-independent :root"),
    light: block(source, /:root,\s*\[data-theme="light"\]\s*\{([^}]*)\}/, "light"),
    dark: block(source, /(?:^|\})\s*\[data-theme="dark"\]\s*\{([^}]*)\}/, 'data-theme="dark"'),
    darkPreferred: block(
      source,
      /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/,
      "preferred dark",
    ),
    reducedMotion: block(
      source,
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{([^}]*)\}/,
      "reduced motion",
    ),
  };
}
