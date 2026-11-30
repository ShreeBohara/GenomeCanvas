import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { AtlasPage } from "./atlas-page.js";
import { parseAtlasSearch, readSearch, writeSearch } from "./atlas-search.js";

const rootRoute = createRootRoute({ component: Outlet });

const atlasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: parseAtlasSearch,
  component: AtlasPage,
});

export const router = createRouter({
  parseSearch: readSearch,
  stringifySearch: writeSearch,
  routeTree: rootRoute.addChildren([atlasRoute]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export { atlasRoute };
