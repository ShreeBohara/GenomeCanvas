import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { AtlasPage } from "./atlas-page.js";
import { type DevSearch, parseDevSearch } from "./dev-switches.js";

export interface AtlasSearch extends DevSearch {
  /** The focused entity, exactly as the address gives it. Validated against the release, not here. */
  readonly focus?: string;
}

// Longer than any identifier, short enough that a pasted essay is not echoed back.
const MAX_FOCUS_LENGTH = 128;

export function parseAtlasSearch(search: Record<string, unknown>): AtlasSearch {
  const focus = search.focus;
  // The router reads "P04637" as a string; a bare number such as ?focus=12 arrives as one.
  const raw =
    typeof focus === "string" ? focus : typeof focus === "number" ? String(focus) : undefined;
  return {
    ...parseDevSearch(search),
    ...(raw !== undefined ? { focus: raw.slice(0, MAX_FOCUS_LENGTH) } : {}),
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
