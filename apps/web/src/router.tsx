import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
} from "@tanstack/react-router";
import { AtlasPage } from "./atlas-page.js";
import { parseAtlasSearch, readSearch, writeSearch } from "./atlas-search.js";
import { Frame } from "./frame.js";

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: () => (
    <Frame variant="page" skipLabel="Skip to the message">
      <div className="atlas-status">
        <h1>Atlas page unavailable</h1>
        <p>This address does not identify a protein or the atlas.</p>
        <a className="underline" href="/">
          Return to current atlas
        </a>
      </div>
    </Frame>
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

// Development only: the shared pieces in both themes. Production builds see
// import.meta.env.DEV as false and drop this route and its page.
const devRoutes = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/dev/pieces",
        component: lazyRouteComponent(() => import("./dev-pieces-page.js"), "DevPiecesPage"),
      }),
    ]
  : [];

export const router = createRouter({
  parseSearch: readSearch,
  stringifySearch: writeSearch,
  routeTree: rootRoute.addChildren([atlasRoute, proteinRoute, ...devRoutes]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export { atlasRoute };
