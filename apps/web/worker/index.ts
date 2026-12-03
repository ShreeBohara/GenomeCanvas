import { app } from "./app.js";
import { serveProteinPage, type ShellAssets } from "./protein-page.js";
import type { ReleaseBucket } from "./bucket.js";
import { RELEASE_PREFIX, serveRelease } from "./release.js";

/** The bindings wrangler.jsonc declares, in every environment. */
export interface Env {
  readonly ASSETS: ShellAssets;
  readonly RELEASES: ReleaseBucket;
}

// The Workers runtime looks for the handler as the module's default export.
export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/p/")) return serveProteinPage(request, env.ASSETS, env.RELEASES);
    if (path.startsWith(RELEASE_PREFIX)) {
      return serveRelease(request, env.RELEASES);
    }
    return app.fetch(request, env);
  },
};
