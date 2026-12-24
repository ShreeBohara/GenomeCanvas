// The reader's theme. It follows the system until the reader presses the
// theme button; the choice is kept in localStorage only while it differs from
// the system, so pressing back to the system's theme lets it follow again.
// index.html applies a kept choice before the first paint.
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

export const THEME_KEY = "gc-theme";
const DARK = "(prefers-color-scheme: dark)";

export function parseTheme(value: unknown): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** What one press of the theme button gives, and what to keep. */
export function toggledTheme(current: Theme, system: Theme): { theme: Theme; kept: Theme | null } {
  const theme: Theme = current === "dark" ? "light" : "dark";
  return { theme, kept: theme === system ? null : theme };
}

interface ThemeState {
  readonly theme: Theme;
  /** Counts the reader's presses, so views that cache colours can redraw. */
  readonly changes: number;
}

const listeners = new Set<() => void>();
let kept: Theme | null = null;
let changes = 0;
let state: ThemeState = { theme: "light", changes };

function systemTheme(): Theme {
  return typeof window !== "undefined" && window.matchMedia(DARK).matches ? "dark" : "light";
}

function readKept(): Theme | null {
  try {
    return parseTheme(window.localStorage.getItem(THEME_KEY));
  } catch {
    // Storage can be refused (private windows, blocked cookies); follow the system.
    return null;
  }
}

function writeKept(theme: Theme | null) {
  try {
    if (theme === null) window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

function publish() {
  const theme = kept ?? systemTheme();
  if (theme !== state.theme || changes !== state.changes) state = { theme, changes };
  for (const listener of listeners) listener();
}

function apply() {
  const root = document.documentElement;
  if (kept === null) delete root.dataset.theme;
  else root.dataset.theme = kept;
}

let started = false;
function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  kept = readKept();
  state = { theme: kept ?? systemTheme(), changes };
  window.matchMedia(DARK).addEventListener("change", publish);
  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_KEY) return;
    kept = parseTheme(event.newValue);
    apply();
    changes += 1;
    publish();
  });
}

function subscribe(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): ThemeState {
  start();
  return state;
}

export function toggleTheme(): void {
  start();
  const next = toggledTheme(state.theme, systemTheme());
  kept = next.kept;
  writeKept(kept);
  apply();
  changes += 1;
  publish();
}

export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, snapshot, () => state);
}
