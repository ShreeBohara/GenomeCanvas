import {
  type Atlas,
  type Camera,
  type MapTrace,
  type TracePlacement,
  TRACE_LIMIT,
  visibleTraceRows,
  type Viewport,
} from "@genomecanvas/engine";
import type { AtlasMap } from "@genomecanvas/query";
import {
  loadMapShapeDirectory,
  loadMapShapeTile,
  type MapShapeDetail,
  type MapShape,
  type MapShapeDirectory,
} from "@genomecanvas/query/map-shapes";

const TILE_LIMIT = 12;
const CACHE_LIMIT = 24;
interface Job {
  tile: number;
  detail: MapShapeDetail;
  key: string;
}

/** One scheduler belongs to exactly one checked release and one live renderer. */
export function streamMapShapes(map: AtlasMap, atlas: Atlas, onUnavailable: () => void) {
  const lifetime = new AbortController();
  const pending = new Map<string, AbortController>();
  const cache = new Map<string, ReadonlyMap<number, MapShape>>();
  const failed = new Set<string>();
  let directory: MapShapeDirectory | null = null;
  let visible: TracePlacement[] = [];
  let desired: Job[] = [];
  let lastView = "";
  let directoryStarted = false;
  let fine = false;
  function publish() {
    const traces: MapTrace[] = [];
    if (directory)
      for (const { row, size } of visible) {
        const tile = directory.tileByRow[row];
        const shape =
          (fine ? cache.get(`${tile}/64`)?.get(row) : undefined) ??
          cache.get(`${tile}/32`)?.get(row);
        if (shape && shape.xyz.length >= 6) traces.push({ ...shape, size });
      }
    atlas.setShapes(traces.sort((a, b) => a.row - b.row));
  }
  function schedule() {
    if (!directory || lifetime.signal.aborted) return;
    const current = directory;
    const selected = new Set<number>();
    visible = visible
      .filter(({ row }) => {
        const tile = current.tileByRow[row] ?? -1;
        if (tile < 0 || (!selected.has(tile) && selected.size >= TILE_LIMIT)) return false;
        selected.add(tile);
        return true;
      })
      .slice(0, TRACE_LIMIT);
    const tiles = [...new Set(visible.map(({ row }) => current.tileByRow[row] as number))];
    desired = (fine ? ([32, 64] as const) : ([32] as const)).flatMap((detail) =>
      tiles.map((tile) => ({ tile, detail, key: `${tile}/${detail}` })),
    );
    const keys = new Set(desired.map((job) => job.key));
    for (const [key, controller] of pending) if (!keys.has(key)) controller.abort();
    for (const key of keys) {
      const hit = cache.get(key);
      if (hit) {
        cache.delete(key);
        cache.set(key, hit);
      }
    }
    publish();
    pump();
  }
  function pump() {
    if (!directory || lifetime.signal.aborted) return;
    for (const job of desired) {
      if (pending.size >= 2) break;
      if (cache.has(job.key) || failed.has(job.key) || pending.has(job.key)) continue;
      if (job.detail === 64 && !cache.has(`${job.tile}/32`)) continue;
      const controller = new AbortController();
      pending.set(job.key, controller);
      void loadMapShapeTile(directory, job.tile, job.detail, { signal: controller.signal })
        .then(
          (rows) => {
            if (controller.signal.aborted || lifetime.signal.aborted) return;
            cache.set(job.key, new Map(rows.map((shape) => [shape.row, shape])));
            while (cache.size > CACHE_LIMIT) {
              const first = cache.keys().next();
              if (first.done) break;
              cache.delete(first.value);
            }
            publish();
          },
          () => {
            if (!controller.signal.aborted && !lifetime.signal.aborted) {
              failed.add(job.key);
              onUnavailable();
            }
          },
        )
        .finally(() => {
          pending.delete(job.key);
          pump();
        });
    }
  }
  return {
    view(camera: Camera, viewport: Viewport) {
      const signature = `${camera.cx},${camera.cy},${camera.zoom},${viewport.width},${viewport.height}`;
      if (lastView === signature) return;
      lastView = signature;
      fine = camera.zoom >= 40;
      visible = visibleTraceRows(map.points, camera, viewport);
      if (visible.length && !directoryStarted) {
        directoryStarted = true;
        void loadMapShapeDirectory(map, { signal: lifetime.signal }).then(
          (result) => {
            if (lifetime.signal.aborted) return;
            directory = result;
            schedule();
          },
          () => {
            if (!lifetime.signal.aborted) onUnavailable();
          },
        );
      }
      schedule();
    },
    dispose() {
      lifetime.abort();
      for (const controller of pending.values()) controller.abort();
      cache.clear();
    },
  };
}
