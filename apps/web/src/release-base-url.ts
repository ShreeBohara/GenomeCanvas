/** Both the browser and the Worker must identify the same current edition. */
export function configuredReleaseUrl(origin: string): URL {
  return new URL(import.meta.env.VITE_RELEASE_BASE_URL || "/release/atlas-sample/", origin);
}
