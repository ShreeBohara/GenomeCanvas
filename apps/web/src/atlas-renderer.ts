let renderer: Promise<typeof import("@genomecanvas/engine")> | undefined;

export function loadAtlasRenderer() {
  renderer ??= import("@genomecanvas/engine");
  return renderer;
}
