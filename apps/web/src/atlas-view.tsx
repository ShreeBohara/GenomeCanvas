import type { Validation } from "@genomecanvas/protocol";
import type { Atlas, FrameInfo, LabelArea } from "@genomecanvas/engine";
import type { AtlasMap, Group, Points, ReleaseDetails } from "@genomecanvas/query";
import { readMapColours } from "@genomecanvas/ui";
import { useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { loadAtlasRenderer } from "./atlas-renderer.js";
import { repeatPoints } from "./dev-switches.js";
import { formatCount, shortName } from "./format.js";
import type { Problem } from "./messages.js";

interface AtlasViewProps {
  readonly map: AtlasMap;
  readonly details: ReleaseDetails | null;
  /** The focused row, or -1. The camera goes to it; the view never changes it. */
  readonly focusedRow: number;
  /** A replayed step without a position shows the whole map on every visit. */
  readonly fitUnplacedStep: boolean;
  /** A placed row was clicked, or chosen with Enter. The caller turns it into a command. */
  readonly onCompare: (accession: string) => Validation | null;
  readonly onChoose: (row: number) => void;
  readonly onProblem: (problem: Problem) => void;
  /** The first frame with the map on it has been drawn. */
  readonly onPainted: () => void;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const DARK = "(prefers-color-scheme: dark)";
const LABEL_FONT = "600 12px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const LABEL_HEIGHT = 18;
// A press that moves further than this is a drag of the map, not a click on a protein.
const CLICK_SLOP = 4;

/** Writes what the renderer drew onto the canvas, where tests and tools can read it. */
function recordFrame(canvas: HTMLCanvasElement, frame: FrameInfo): void {
  const { counters, camera } = frame;
  canvas.dataset.instances = String(counters.instances);
  canvas.dataset.drawCalls = String(counters.drawCalls);
  canvas.dataset.triangles = String(counters.triangles);
  canvas.dataset.pointCount = String(counters.points);
  canvas.dataset.shapeCount = String(counters.shapes);
  canvas.dataset.segments = String(counters.segments);
  canvas.dataset.bufferBytes = String(counters.bufferBytes);
  canvas.dataset.camera = `${camera.cx},${camera.cy},${camera.zoom}`;
}

interface LabelSpec {
  readonly group: Group;
  readonly width: number;
}

/** Labelled groups, largest first, with their text measured once. */
function labelSpecs(details: ReleaseDetails | null): LabelSpec[] {
  if (details === null) return [];
  const context = document.createElement("canvas").getContext("2d");
  if (context !== null) context.font = LABEL_FONT;
  return details.groups
    .filter((g) => g.label !== null)
    .sort((a, b) => b.size - a.size || a.group - b.group)
    .map((group) => ({
      group,
      // 8 px of padding; a rough width if the browser gives no 2D context.
      width:
        (context?.measureText(group.label as string).width ?? 7 * (group.label as string).length) +
        8,
    }));
}

function outlineBoxes(atlas: Atlas): LabelArea[] {
  const boxes: LabelArea[] = [];
  for (const [row, size] of atlas.shapeRows()) {
    const centre = atlas.project(row);
    if (!centre) continue;
    const r = size / 2 + 2;
    boxes.push({
      left: centre.x - r,
      right: centre.x + r,
      top: centre.y - r,
      bottom: centre.y + r,
    });
  }
  return boxes;
}

function labelPosition(
  at: { x: number; y: number },
  w: number,
  h: number,
  size: number,
  viewport: { width: number; height: number },
  reserved: readonly LabelArea[],
) {
  const gap = size ? size / 2 + 7 : 14;
  const right = { left: at.x + gap, top: at.y - h / 2, flip: false };
  const left = { left: at.x - gap - w, top: at.y - h / 2, flip: true };
  const preferred = right.left + w <= viewport.width ? [right, left] : [left, right];
  const spots = [
    ...preferred,
    { left: at.x - w / 2, top: at.y - gap - h, flip: false },
    { left: at.x - w / 2, top: at.y + gap, flip: false },
  ];
  return (
    spots.find(
      (p) =>
        p.left >= 0 &&
        p.top >= 0 &&
        p.left + w <= viewport.width &&
        p.top + h <= viewport.height &&
        !reserved.some(
          (box) =>
            p.left < box.right &&
            p.left + w > box.left &&
            p.top < box.bottom &&
            p.top + h > box.top,
        ),
    ) ??
    preferred[0] ??
    right
  );
}

export function AtlasView({
  map,
  details,
  focusedRow,
  fitUnplacedStep,
  onCompare,
  onChoose,
  onProblem,
  onPainted,
}: AtlasViewProps) {
  const search = useSearch({ from: "/" });
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pinRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const groupLayerRef = useRef<HTMLDivElement>(null);
  const atlasRef = useRef<Atlas | null>(null);
  const engineRef = useRef<typeof import("@genomecanvas/engine") | null>(null);
  const activeRef = useRef(-1);
  const focusedRef = useRef(focusedRow);
  focusedRef.current = focusedRow;
  const keyboardRef = useRef(false);
  const labelsRef = useRef<LabelSpec[]>([]);
  const pressRef = useRef<{ x: number; y: number } | null>(null);

  const [shapeProblem, setShapeProblem] = useState(false);
  const hasShapeFiles = Object.keys(map.manifest.shapeFiles ?? {}).length > 0;
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState(-1);
  const [centred, setCentred] = useState(-1);
  const [keyboard, setKeyboard] = useState(false);

  const points: Points = useMemo(
    () =>
      import.meta.env.DEV && search.repeat !== undefined
        ? repeatPoints(map.points, search.repeat)
        : map.points,
    [map, search.repeat],
  );
  const proteinAt = useCallback(
    (row: number) =>
      row < 0 || details === null ? undefined : details.proteins[row % details.proteins.length],
    [details],
  );

  const specs = useMemo(() => labelSpecs(details), [details]);
  labelsRef.current = specs;

  const active = hovered >= 0 ? hovered : keyboard ? centred : focusedRow;
  activeRef.current = hovered >= 0 || keyboard ? active : -1;
  keyboardRef.current = keyboard;

  const placeHoverLabel = useCallback(() => {
    const label = labelRef.current;
    const atlas = atlasRef.current;
    if (label === null || atlas === null) return;
    const at = atlas.project(activeRef.current);
    if (at === null) return;
    const size = atlas.shapeRows().get(activeRef.current) ?? 0;
    if (size) {
      const { left, top } = labelPosition(
        at,
        label.offsetWidth,
        label.offsetHeight,
        size,
        atlas.viewport(),
        outlineBoxes(atlas),
      );
      label.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    } else {
      const flip = at.x > atlas.viewport().width - 260;
      label.style.transform = `translate(${Math.round(at.x + (flip ? -14 : 14))}px,${Math.round(at.y - 14)}px) translateX(${flip ? "-100%" : "0"})`;
    }
  }, []);

  // Group names over the map: re-placed on every frame the camera moves.
  const placeGroupLabels = useCallback(() => {
    const layer = groupLayerRef.current;
    const atlas = atlasRef.current;
    const engine = engineRef.current;
    if (layer === null || atlas === null || engine === null) return;
    const specs = labelsRef.current;
    const candidates = specs.map((s, i) => {
      const at = atlas.projectWorld(s.group.centre[0], s.group.centre[1]);
      return { key: i, x: at.x, y: at.y, width: s.width, height: LABEL_HEIGHT };
    });
    const { width, height } = atlas.viewport();
    const insets = atlas.insets();
    const area = {
      left: insets.left,
      top: insets.top,
      right: width - insets.right,
      bottom: height - insets.bottom,
    };
    // The focused protein stays visible: no label may sit on it.
    const focus = atlas.project(focusedRef.current);
    const reserved =
      focus === null
        ? []
        : [{ left: focus.x - 12, top: focus.y - 12, right: focus.x + 12, bottom: focus.y + 12 }];
    const outlines = outlineBoxes(atlas);
    reserved.push(...outlines);
    const pin = pinRef.current;
    if (pin !== null) {
      pin.hidden =
        focus === null || focus.x < 0 || focus.y < 0 || focus.x > width || focus.y > height;
      if (!pin.hidden && focus !== null) {
        const size = atlas.shapeRows().get(focusedRef.current) ?? 0;
        const { left, top, flip } = labelPosition(
          focus,
          pin.offsetWidth,
          pin.offsetHeight,
          size,
          atlas.viewport(),
          outlines,
        );
        pin.dataset.shapeSize = String(size);
        pin.dataset.flip = String(flip);
        pin.dataset.shape = String(atlas.hasShape(focusedRef.current));
        pin.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        reserved.push({ left, top, right: left + pin.offsetWidth, bottom: top + pin.offsetHeight });
      }
    }
    const placed = new Map(
      engine.placeLabels(candidates, area, reserved, width < 600 ? 27 : 43).map((p) => [p.key, p]),
    );
    const children = layer.children;
    for (let i = 0; i < children.length; i++) {
      const element = children[i] as HTMLElement;
      const p = placed.get(i);
      element.hidden = p === undefined;
      if (p !== undefined)
        element.style.transform = `translate(${Math.round(p.left)}px, ${Math.round(p.top)}px)`;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const surface = surfaceRef.current;
    if (canvas === null || surface === null) return;
    let disposed = false;
    let painted = false;
    setShapeProblem(false);
    let streaming: ReturnType<typeof import("./atlas-shapes.js").streamMapShapes> | undefined;
    let requested = false;
    const cleanups: (() => void)[] = [];

    loadAtlasRenderer().then(
      (engine) => {
        if (disposed) return;
        let atlas: Atlas;
        try {
          atlas = engine.createAtlas(canvas, {
            beforeFrame: (camera, viewport) => {
              if (!painted || !hasShapeFiles || points !== map.points) return;
              if (streaming) {
                streaming.view(camera, viewport);
                return;
              }
              if (camera.zoom < engine.TRACE_MIN_ZOOM || requested) return;
              requested = true;
              void import("./atlas-shapes.js").then(
                ({ streamMapShapes }) => {
                  if (disposed) return;
                  streaming = streamMapShapes(map, atlas, () => setShapeProblem(true));
                  streaming.view(atlas.camera(), atlas.viewport());
                },
                () => {
                  if (!disposed) setShapeProblem(true);
                },
              );
            },
            onFrame: (frame) => {
              recordFrame(canvas, frame);
              if (!painted && frame.counters.instances > 0) {
                painted = true;
                performance.mark("gc:map-painted");
                onPainted();
              }
              if (keyboardRef.current) {
                const { width, height } = atlas.viewport();
                setCentred(atlas.pick(width / 2, height / 2, Math.max(width, height)));
              }
              placeHoverLabel();
              placeGroupLabels();
            },
          });
        } catch (error) {
          if (error instanceof engine.AtlasUnavailableError) onProblem("cannot_draw");
          else throw error;
          return;
        }
        engineRef.current = engine;
        atlasRef.current = atlas;
        cleanups.push(() => {
          streaming?.dispose();
          atlasRef.current = null;
          atlas.dispose();
          setReady(false);
        });

        const classIds = map.manifest.categories.map((c) => c.id);
        const applyColours = () =>
          atlas.setStyle(readMapColours(document.documentElement, classIds));
        applyColours();
        const dark = window.matchMedia(DARK);
        dark.addEventListener("change", applyColours);
        cleanups.push(() => dark.removeEventListener("change", applyColours));

        const resize = () => {
          const rect = canvas.getBoundingClientRect();
          atlas.resize(rect.width, rect.height, window.devicePixelRatio || 1);
        };
        resize();
        atlas.setPoints(points);
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        cleanups.push(() => observer.disconnect());

        const reducedMotion = window.matchMedia(REDUCED_MOTION);
        cleanups.push(
          engine.attachControls(surface, atlas, {
            reducedMotion: () => reducedMotion.matches,
            onHover: (sx, sy) => setHovered(atlas.pick(sx, sy)),
            onLeave: () => setHovered(-1),
          }),
        );
        setReady(true);

        if (import.meta.env.DEV && search.measure !== undefined) {
          const measurePath = () => {
            void atlas.measure(search.measure ?? 120, true).then((result) => {
              if (!disposed)
                document.documentElement.dataset.shapeMeasurement = JSON.stringify(result);
            });
          };
          window.addEventListener("gc:measure-path", measurePath);
          cleanups.push(() => window.removeEventListener("gc:measure-path", measurePath));
          atlas.measure(search.measure).then((result) => {
            const report = { instances: result.counters.instances, rows: points.count, ...result };
            document.documentElement.dataset.measurement = JSON.stringify(report);
            console.info("GenomeCanvas frame measurement", report);
          });
        }
      },
      (error: unknown) => {
        console.error("The map's renderer could not be loaded:", error);
        if (!disposed) onProblem("graphics_unavailable");
      },
    );

    return () => {
      disposed = true;
      for (const cleanup of cleanups.reverse()) cleanup();
    };
  }, [
    points,
    map,
    hasShapeFiles,
    onProblem,
    onPainted,
    placeHoverLabel,
    placeGroupLabels,
    search.measure,
  ]);

  // The reading pane may have resized in this same commit. Focus against the
  // visible map instead of whichever size the last ResizeObserver saw.
  useLayoutEffect(() => {
    const atlas = atlasRef.current;
    const canvas = canvasRef.current;
    if (!ready || !atlas || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    atlas.resize(rect.width, rect.height, window.devicePixelRatio || 1);
    if (focusedRow < 0) {
      placeGroupLabels();
      return;
    }
    const placed = atlas.focusRow(focusedRow, {
      reducedMotion: window.matchMedia(REDUCED_MOTION).matches,
    });
    if (!placed) {
      if (fitUnplacedStep) atlas.fit();
      placeGroupLabels();
    }
  }, [ready, focusedRow, fitUnplacedStep, placeGroupLabels]);

  useEffect(() => {
    atlasRef.current?.setHighlight(active);
    placeHoverLabel();
  }, [active, placeHoverLabel]);

  // Group labels appear when the groups arrive, without waiting for the camera to move.
  useEffect(() => {
    if (ready && details !== null) placeGroupLabels();
  }, [ready, details, placeGroupLabels]);

  const hoveredProtein = hovered >= 0 || keyboard ? proteinAt(active) : undefined;
  const categories = map.manifest.categories;
  const focusedProtein = proteinAt(focusedRow);
  const centredProtein = keyboard ? proteinAt(centred) : undefined;

  const local = (event: { clientX: number; clientY: number }) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };

  return (
    <>
      <div className="map-drawing">
        {/* The focusable, labelled map; the canvas inside it is only pixels. */}
        <div
          ref={surfaceRef}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: an application region takes keyboard input by design; the arrow keys move the map
          tabIndex={0}
          role="application"
          aria-roledescription="map"
          aria-label={`Map of ${formatCount(map.manifest.placedCount)} proteins, coloured by broad role`}
          aria-describedby="atlas-keys"
          className="absolute inset-0 touch-none outline-none focus-visible:outline-2 focus-visible:outline-focus focus-visible:-outline-offset-4"
          onFocus={(event) => setKeyboard(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => setKeyboard(false)}
          onPointerDown={(event) => {
            pressRef.current = local(event);
          }}
          onClick={(event) => {
            const press = pressRef.current;
            const at = local(event);
            pressRef.current = null;
            if (press === null || Math.hypot(at.x - press.x, at.y - press.y) > CLICK_SLOP) return;
            const row = atlasRef.current?.pick(at.x, at.y) ?? -1;
            if (row >= 0) onChoose(row % map.points.count);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && centred >= 0) {
              event.preventDefault();
              onChoose(centred % map.points.count);
            }
          }}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
        <p id="atlas-keys" className="sr-only">
          Arrow keys move the map, plus and minus zoom, and zero shows every protein. The protein
          nearest the centre is read out; Enter focuses it.
        </p>
        <p aria-live="polite" className="sr-only" data-testid="centre-announcement">
          {centredProtein
            ? `${shortName(centredProtein)}, ${centredProtein.name ?? ""}, ${categories[centredProtein.category]?.label ?? ""}`
            : ""}
        </p>

        <div
          ref={groupLayerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {specs.map((spec) => (
            <span key={spec.group.group} hidden data-testid="group-label" className="group-label">
              {spec.group.label}
            </span>
          ))}
        </div>

        <span className="focus-pin" data-testid="focus-pin" ref={pinRef} aria-hidden="true" hidden>
          {focusedProtein ? shortName(focusedProtein) : ""}
        </span>

        {keyboard ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-focus"
          />
        ) : null}

        <div
          ref={labelRef}
          data-testid="protein-label"
          hidden={hoveredProtein === undefined}
          className="pointer-events-none absolute top-0 left-0 z-20 max-w-60 rounded-sm border border-line bg-surface px-2 py-1 shadow-sm"
        >
          {hoveredProtein ? (
            <>
              <p className="font-mono font-semibold text-sm">{shortName(hoveredProtein)}</p>
              <p className="text-muted text-xs">{hoveredProtein.name ?? ""}</p>
            </>
          ) : null}
        </div>
      </div>

      {shapeProblem ? (
        <p className="map-shape-notice" role="status">
          Some predicted backbones could not be loaded or checked. Verified positions are still
          shown.
        </p>
      ) : null}
      <div className="map-tools">
        {hasShapeFiles && focusedRow >= 0 && Number.isFinite(points.x[focusedRow]) ? (
          <button
            type="button"
            className="map-tool shape-zoom"
            onClick={() => {
              if (!focusedProtein) return;
              const checked = onCompare(focusedProtein.accession);
              if (checked?.ok && checked.command.type === "compare-shapes")
                atlasRef.current?.compareRow(checked.command.row);
            }}
          >
            Compare shapes
          </button>
        ) : null}
        <MapButton label="Zoom in" onClick={() => atlasRef.current?.zoomBy(1.25)}>
          +
        </MapButton>
        <MapButton label="Zoom out" onClick={() => atlasRef.current?.zoomBy(0.8)}>
          −
        </MapButton>
        <MapButton label="Show every protein" onClick={() => atlasRef.current?.fit()}>
          ⤢
        </MapButton>
      </div>
    </>
  );
}

function MapButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="map-tool">
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
