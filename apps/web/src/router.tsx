import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
} from "@tanstack/react-router";
import { AtlasPage } from "./atlas-page.js";
import { parseAtlasSearch, readSearch, writeSearch } from "./atlas-search.js";

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: () => (
    <main className="atlas-status">
      <h1>Atlas page unavailable</h1>
      <p>This address does not identify a protein or the atlas.</p>
      <a className="underline" href="/">
        Return to current atlas
      </a>
    </main>
  ),
});

const atlasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: parseAtlasSearch,
  component: AtlasPage,
});

const proteinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/p/$accession",
  component: lazyRouteComponent(() => import("./protein-page.js"), "ProteinPage"),
});

export const router = createRouter({
  parseSearch: readSearch,
  stringifySearch: writeSearch,
  routeTree: rootRoute.addChildren([atlasRoute, proteinRoute]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export { atlasRoute };
