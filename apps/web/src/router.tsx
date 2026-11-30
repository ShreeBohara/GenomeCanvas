import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { AtlasPage } from "./atlas-page.js";
import { type DevSearch, parseDevSearch } from "./dev-switches.js";

export interface AtlasSearch extends DevSearch {
  /**
   * The focused entity, exactly as the address gives it; several when the key
   * is repeated. Validated against the release, not here.
   */
  readonly focus?: string | readonly string[];
}

// Longer than any identifier, short enough that a pasted essay is not echoed back.
const MAX_FOCUS_LENGTH = 128;

// The router reads "P04637" as a string; a bare number such as ?focus=12 arrives as one.
function asText(value: unknown): string | undefined {
  if (typeof value === "string") return value.slice(0, MAX_FOCUS_LENGTH);
  if (typeof value === "number") return String(value);
  return undefined;
}

export function parseAtlasSearch(search: Record<string, unknown>): AtlasSearch {
  const focus = search.focus;
  const raw = Array.isArray(focus)
    ? focus
        .slice(0, 16)
        .map(asText)
        .filter((v): v is string => v !== undefined)
    : asText(focus);
  return {
    ...parseDevSearch(search),
    ...(raw !== undefined ? { focus: raw } : {}),
  };
}

const rootRoute = createRootRoute({ component: Outlet });

const atlasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: parseAtlasSearch,
  component: AtlasPage,
});

export const router = createRouter({ routeTree: rootRoute.addChildren([atlasRoute]) });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export { atlasRoute };
