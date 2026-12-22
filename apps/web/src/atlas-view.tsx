import type { Atlas, LabelArea } from "@genomecanvas/engine";
import type { AtlasMap, Points, ReleaseDetails } from "@genomecanvas/query";
import { readMapColours } from "@genomecanvas/ui";
import { useSearch } from "@tanstack/react-router";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { loadAtlasRenderer } from "./atlas-renderer.js";
import { placeCallouts } from "./callouts.js";
import { repeatPoints } from "./dev-switches.js";
import { formatCount, shortName } from "./format.js";
import { IconButton } from "./icon-button.js";
import { MinusIcon, PlusIcon, WholeMapIcon } from "./icons.js";
import { type Box, inside, overlap, PHONE_WIDTH } from "./map-layout.js";
import { exposeMapState } from "./map-state.js";
import type { Problem } from "./messages.js";
import { NAME_HEIGHT, nameRoom, type RegionName, useRegionNames } from "./region-names.js";
import { recedeGreys, roleColour } from "./role-colours.js";
import type { Signal } from "./signal.js";
import { useTheme } from "./theme.js";
import { countRoles, type MapView } from "./view-counts.js";

/** Where the controls and panels stand, in the map's own pixels. */
export interface Arrangement {
  /** How far panels reach in from each edge: fitting and focusing aim at the rest. */
  readonly insets: { left: number; top: number; right: number; bottom: number };
  readonly covered: readonly Box[];
  /** Words that stand on the map itself, which its names keep clear of. */
  readonly words: readonly Box[];
}

export type ChosenBy = "pointer" | "keyboard";

interface AtlasViewProps {
  readonly map: AtlasMap;
  readonly details: ReleaseDetails | null;
  /** The engine, for controls that live outside the map. Null until it is drawn. */
  readonly atlasRef: RefObject<Atlas | null>;
  /** The focused row, or -1. The camera goes to it; the view never changes it. */
  readonly focusedRow: number;
  /** The rows of the focused protein's closest proteins, named where they are in view. */
  readonly closest: readonly number[];
  /** The ids of the roles brought out; empty when every role is drawn alike. */
  readonly roles: readonly string[];
  /** A replayed step without a position shows the whole map on every visit. */
  readonly fitUnplacedStep: boolean;
  /** Arranges the panels and says where they are. */
  readonly arrange: () => Arrangement;
  /** Changes when the panels may have moved. */
  readonly layout: string;
  /** Changes when the focused protein should be brought back into the uncovered part. */
  readonly refocus: string;
  readonly counts: Signal<readonly number[]>;
  readonly view: Signal<MapView | null>;
  /** A placed row was clicked, or chosen with Enter. The caller turns it into a command. */
  readonly onChoose: (row: number, by: ChosenBy) => void;
  /** Empty map was clicked. */
  readonly onLetGo: () => void;
  readonly onProblem: (problem: Problem) => void;
  /** The first frame with the map on it has been drawn. */
  readonly onPainted: () => void;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const MOVE_KEYS = /^(Arrow(Up|Down|Left|Right)|[-+=0])$/;
const NOTHING_COVERED: Arrangement = {
  insets: { left: 0, top: 0, right: 0, bottom: 0 },
  covered: [],
  words: [],
};

const FEW_PROTEINS = 2000;

const motion = () => ({ reducedMotion: window.matchMedia(REDUCED_MOTION).matches });

function around(x: number, y: number, r: number): Box {
  return { left: x - r, right: x + r, top: y - r, bottom: y + r };
}

function outlineBoxes(atlas: Atlas): LabelArea[] {
  const boxes: LabelArea[] = [];
  for (const [row, size] of atlas.shapeRows()) {
    const centre = atlas.project(row);
    if (centre) boxes.push(around(centre.x, centre.y, size / 2 + 2));
  }
  return boxes;
}

/** The middle of what the panels leave uncovered. */
function middle(atlas: Atlas): { x: number; y: number } {
  const { width, height } = atlas.viewport();
  const { left, top, right, bottom } = atlas.insets();
  return { x: (left + width - right) / 2, y: (top + height - bottom) / 2 };
}

/** The protein nearest the middle of the map, which the keyboard reads out and Enter chooses. */
function centreRow(atlas: Atlas): number {
  const { width, height } = atlas.viewport();
  const { x, y } = middle(atlas);
  return atlas.pick(x, y, Math.max(width, height));
}

function labelPosition(
  at: { x: number; y: number },
  w: number,
  h: number,
  size: number,
  viewport: { width: number; height: number },
  reserved: readonly LabelArea[],
) {
  const gap = size ? size / 2 + 7 : 16;
  const right = { left: at.x + gap, top: at.y - h / 2, flip: false };
  const left = { left: at.x - gap - w, top: at.y - h / 2, flip: true };
  const preferred = right.left + w <= viewport.width ? [right, left] : [left, right];
  const spots = [
    ...preferred,
    { left: at.x - w / 2, top: at.y - gap - h, flip: false },
    { left: at.x - w / 2, top: at.y + gap, flip: false },
  ];
  return (
    spots.find((p) => {
      const box = { left: p.left, top: p.top, right: p.left + w, bottom: p.top + h };
      return (
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= viewport.width &&
        box.bottom <= viewport.height &&
        !reserved.some((other) => overlap(box, other))
      );
    }) ??
    preferred[0] ??
    right
  );
}

/** The map's extent across, to tell the whole map from a part of it. */
function spanOf(points: Points): number {
  let least = Number.POSITIVE_INFINITY;
  let most = Number.NEGATIVE_INFINITY;
  for (const x of points.x) {
    if (x < least) least = x;
    if (x > most) most = x;
  }
  return most - least;
}

export function AtlasView({
  map,
  details,
  atlasRef,
  focusedRow,
  closest,
  roles,
  fitUnplacedStep,
  arrange,
  layout,
  refocus,
  counts,
  view,
  onChoose,
  onLetGo,
  onProblem,
  onPainted,
}: AtlasViewProps) {
  const search = useSearch({ from: "/" });
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pinRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const nameLayerRef = useRef<HTMLDivElement>(null);
  const calloutLayerRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<SVGPathElement>(null);
  const engineRef = useRef<typeof import("@genomecanvas/engine") | null>(null);
  const arrangementRef = useRef(NOTHING_COVERED);
  const labelledRef = useRef(-1);
  const focusedRef = useRef(focusedRow);
  focusedRef.current = focusedRow;
  const closestRef = useRef(closest);
  closestRef.current = closest;
  const chooseRef = useRef(onChoose);
  chooseRef.current = onChoose;
  const letGoRef = useRef(onLetGo);
  letGoRef.current = onLetGo;
  const arrangeRef = useRef(arrange);
  arrangeRef.current = arrange;
  const keyboardRef = useRef(false);
  const namesRef = useRef<readonly RegionName[]>([]);
  const namedRef = useRef<{ element: HTMLElement; box: Box }[]>([]);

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
  const span = useMemo(() => spanOf(points), [points]);
  const proteinAt = useCallback(
    (row: number) =>
      row < 0 || details === null ? undefined : details.proteins[row % details.proteins.length],
    [details],
  );

  const names = useRegionNames(details);
  namesRef.current = names;

  // The engine rings the protein under the pointer itself; this is the one chosen or centred.
  const highlighted = keyboard ? centred : focusedRow;
  const active = hovered >= 0 ? hovered : keyboard ? centred : -1;
  // The protein the floating card names, or -1. The chosen one already carries its name.
  const labelled = active === focusedRow ? -1 : active;
  labelledRef.current = labelled;
  keyboardRef.current = keyboard;

  // The card beside the protein under the pointer, and the region names it would cover.
  const placeCard = useCallback(() => {
    const card = labelRef.current;
    const atlas = atlasRef.current;
    if (card === null || atlas === null) return;
    const row = labelledRef.current;
    const at = row < 0 ? null : atlas.project(row);
    let box: Box | null = null;
    if (at !== null) {
      const size = atlas.shapeRows().get(row) ?? 0;
      const w = card.offsetWidth;
      const h = card.offsetHeight;
      const { covered } = arrangementRef.current;
      const { left, top } = labelPosition(at, w, h, size, atlas.viewport(), covered);
      card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      box = { left, top, right: left + w, bottom: top + h };
    }
    for (const named of namedRef.current)
      named.element.toggleAttribute("data-covered", box !== null && overlap(named.box, box, 2));
  }, [atlasRef]);

  // Everything that stands on the map: placed again whenever what is drawn moves.
  const placeAll = useCallback(() => {
    const atlas = atlasRef.current;
    const engine = engineRef.current;
    const layer = nameLayerRef.current;
    if (layer === null || atlas === null || engine === null) return;
    const viewport = atlas.viewport();
    const { width, height } = viewport;
    const { covered, words } = arrangementRef.current;
    const camera = atlas.camera();
    const now: MapView = { ...camera, width, height };
    view.set(now);
    counts.set(countRoles(points, map.manifest.categories.length, now, covered));

    const reticle = reticleRef.current;
    if (reticle !== null) {
      const { x, y } = middle(atlas);
      reticle.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }

    // Nothing may stand on the chosen protein, on its closest or on a panel.
    const reserved: LabelArea[] = [...covered, ...words, ...outlineBoxes(atlas)];
    const seen = (at: { x: number; y: number }) =>
      at.x >= 0 && at.y >= 0 && at.x <= width && at.y <= height && !inside(covered, at.x, at.y);
    const focus = atlas.project(focusedRef.current);
    const focusSeen = focus !== null && seen(focus);

    const callouts = calloutLayerRef.current;
    let lines = "";
    if (callouts !== null) {
      const children = Array.from(callouts.children) as HTMLElement[];
      const targets =
        focus === null || !focusSeen
          ? []
          : closestRef.current.flatMap((row, key) => {
              const at = atlas.project(row);
              const element = children[key];
              if (at === null || element === undefined || !seen(at)) return [];
              reserved.push(around(at.x, at.y, 9));
              return [{ key, x: at.x, y: at.y, width: element.offsetWidth }];
            });
      const { top, bottom } = atlas.insets();
      const area = { left: 8, top: top + 8, right: width - 8, bottom: height - bottom - 8 };
      const placed = new Map(
        (focus === null ? [] : placeCallouts(focus, targets, area, covered)).map((c) => [c.key, c]),
      );
      children.forEach((element, key) => {
        const callout = placed.get(key);
        element.dataset.shown = String(callout !== undefined);
        if (callout === undefined) return;
        const { box, line, side } = callout;
        element.dataset.side = side;
        element.style.transform = `translate(${Math.round(box.left)}px, ${Math.round(box.top)}px)`;
        reserved.push(box);
        lines += `M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
      });
    }
    linesRef.current?.setAttribute("d", lines);

    if (focus !== null) reserved.push(around(focus.x, focus.y, 13));
    const pin = pinRef.current;
    if (pin !== null) {
      pin.hidden = !focusSeen;
      if (focusSeen) {
        const size = atlas.shapeRows().get(focusedRef.current) ?? 0;
        const w = pin.offsetWidth;
        const h = pin.offsetHeight;
        const others = reserved.slice(0, -1);
        const { left, top, flip } = labelPosition(focus, w, h, size, viewport, others);
        pin.dataset.shapeSize = String(size);
        pin.dataset.flip = String(flip);
        pin.dataset.shape = String(atlas.hasShape(focusedRef.current));
        pin.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        reserved.push({ left, top, right: left + w, bottom: top + h });
      }
    }

    const zoomedIn = camera.zoom * span > 1.5 * Math.min(width, height);
    const { most, gap } = nameRoom(width <= PHONE_WIDTH, zoomedIn);
    // Where proteins are large enough to tell apart, a name stands above its own and not on it.
    const lift = zoomedIn || map.manifest.placedCount < FEW_PROTEINS ? NAME_HEIGHT / 2 + 7 : 0;
    const candidates = namesRef.current.map(({ group, width: w }, key) => {
      const at = atlas.projectWorld(group.point[0], group.point[1]);
      return { key, x: at.x, y: at.y - lift, width: w, height: NAME_HEIGHT };
    });
    const area = { left: 6, top: 6, right: width - 6, bottom: height - 6 };
    const free = candidates.filter(
      ({ x, y, width: w }) =>
        !reserved.some((box) =>
          overlap(
            { left: x - w / 2, right: x + w / 2, top: y - NAME_HEIGHT / 2, bottom: y + 9 },
            box,
            5,
          ),
        ),
    );
    const placed = new Map(
      engine
        .placeLabels(free, area, [], gap)
        .slice(0, most)
        .map((p) => [p.key, p]),
    );
    namedRef.current = [];
    (Array.from(layer.children) as HTMLElement[]).forEach((element, key) => {
      const p = placed.get(key);
      element.hidden = p === undefined;
      if (p === undefined) return;
      element.style.transform = `translate(${Math.round(p.left)}px, ${Math.round(p.top)}px)`;
      const w = namesRef.current[key]?.width ?? 0;
      const box = { left: p.left, top: p.top, right: p.left + w, bottom: p.top + NAME_HEIGHT };
      namedRef.current.push({ element, box });
    });
    placeCard();
  }, [atlasRef, counts, map, placeCard, points, span, view]);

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
        const streamShapes = (camera: { zoom: number }) => {
          if (!painted || !hasShapeFiles || points !== map.points) return;
          if (streaming) {
            streaming.view(atlas.camera(), atlas.viewport());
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
        };
        try {
          atlas = engine.createAtlas(canvas, {
            // Called only when what is drawn moved, never on a frame that only redraws.
            onView: (camera) => {
              streamShapes(camera);
              if (keyboardRef.current) setCentred(centreRow(atlas));
              placeAll();
            },
            onHover: (row) => {
              setHovered(row);
              surface.toggleAttribute("data-pointing", row >= 0);
            },
            onPainted: () => {
              painted = true;
              performance.mark("gc:map-painted");
              onPainted();
              streamShapes(atlas.camera());
            },
          });
        } catch (error) {
          if (error instanceof engine.AtlasUnavailableError) onProblem("cannot_draw");
          else throw error;
          return;
        }
        engineRef.current = engine;
        atlasRef.current = atlas;
        cleanups.push(exposeMapState(canvas, atlas));
        cleanups.push(() => {
          streaming?.dispose();
          atlasRef.current = null;
          atlas.dispose();
          setReady(false);
        });

        // The engine caps the ratio its drawing buffer uses.
        const resize = () => {
          const rect = canvas.getBoundingClientRect();
          atlas.resize(rect.width, rect.height, window.devicePixelRatio || 1);
          arrangementRef.current = arrangeRef.current();
          atlas.setInsets(arrangementRef.current.insets);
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
            onSelect: (row) => {
              if (row >= 0) chooseRef.current(row % map.points.count, "pointer");
              else letGoRef.current();
            },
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
  }, [points, map, atlasRef, hasShapeFiles, onProblem, onPainted, placeAll, search.measure]);

  // A theme or a role that changes only recolours the map: the reader keeps their place on it.
  const { theme, changes } = useTheme();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the tokens the colours are read from change with the theme.
  useLayoutEffect(() => {
    const atlas = atlasRef.current;
    if (!ready || atlas === null) return;
    const root = document.documentElement;
    const ids = map.manifest.categories.map((c) => c.id);
    const field = getComputedStyle(root).getPropertyValue("--gc-bg").trim();
    atlas.setStyle(recedeGreys(readMapColours(root, ids), ids, roles, field));
    const shown = roles.map((role) => ids.indexOf(role));
    atlas.setRoleFilter(shown.length === 0 ? null : { roles: shown, others: "dim" }, motion());
  }, [ready, theme, changes, roles, map, atlasRef]);

  // Panels may have opened, closed or changed size in this same commit, so the
  // map learns what they cover before it moves.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `layout` says that the panels may have moved.
  useLayoutEffect(() => {
    const atlas = atlasRef.current;
    const canvas = canvasRef.current;
    if (!ready || !atlas || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    atlas.resize(rect.width, rect.height, window.devicePixelRatio || 1);
    arrangementRef.current = arrangeRef.current();
    atlas.setInsets(arrangementRef.current.insets, motion());
    placeAll();
  }, [ready, layout, placeAll]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `refocus` asks for the same protein again.
  useLayoutEffect(() => {
    const atlas = atlasRef.current;
    if (!ready || !atlas || focusedRow < 0) return;
    const placed = atlas.focusRow(focusedRow, motion());
    if (!placed && fitUnplacedStep) atlas.fit(motion());
  }, [ready, focusedRow, fitUnplacedStep, refocus, atlasRef]);

  useEffect(() => {
    if (ready) atlasRef.current?.setHighlight(highlighted);
  }, [ready, highlighted, atlasRef]);

  // The card moves to the protein it names whenever that changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: placed again when the protein it names changes.
  useLayoutEffect(() => {
    placeCard();
  }, [labelled, placeCard]);

  // Moving to the map from the keyboard reads out the protein at the centre at once.
  useEffect(() => {
    const atlas = atlasRef.current;
    if (ready && keyboard && atlas !== null) setCentred(centreRow(atlas));
  }, [ready, keyboard, atlasRef]);

  // Names appear when they arrive, without waiting for the camera to move.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the names and the closest proteins are what is placed.
  useLayoutEffect(() => {
    if (ready) placeAll();
  }, [ready, names, closest, focusedRow, keyboard, placeAll]);

  const categories = map.manifest.categories;
  const labelledProtein = proteinAt(labelled);
  const labelledRole = labelledProtein ? categories[labelledProtein.category] : undefined;
  const focusedProtein = proteinAt(focusedRow);
  const centredProtein = keyboard ? proteinAt(centred) : undefined;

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
          className="map-surface"
          onFocus={(event) => setKeyboard(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => setKeyboard(false)}
          onPointerDown={() => setKeyboard(false)}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const atlas = atlasRef.current;
            // A key works the map however the focus came to it, a click included.
            if (MOVE_KEYS.test(event.key)) setKeyboard(true);
            if (event.key !== "Enter" || atlas === null) return;
            event.preventDefault();
            // Enter takes the protein that is marked: under the pointer, or else in the middle.
            const row = !keyboard && hovered >= 0 ? hovered : centreRow(atlas);
            if (row >= 0) onChoose(row % map.points.count, "keyboard");
          }}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
        <p id="atlas-keys" className="sr-only">
          Arrow keys move the map, plus and minus zoom, and zero shows every protein. The protein
          nearest the centre is read out; Enter focuses it, and Escape lets it go.
        </p>
        <p aria-live="polite" className="sr-only" data-testid="centre-announcement">
          {centredProtein
            ? `${shortName(centredProtein)}, ${centredProtein.name ?? ""}, ${categories[centredProtein.category]?.label ?? ""}`
            : ""}
        </p>

        <div
          ref={nameLayerRef}
          aria-hidden="true"
          className="map-names"
          data-quiet={focusedRow >= 0}
        >
          {names.map(({ group, text }) => (
            <span key={group.group} hidden data-testid="group-label" className="group-label">
              {text}
            </span>
          ))}
        </div>

        <svg aria-hidden="true" focusable="false" className="callout-lines">
          <path ref={linesRef} />
        </svg>
        <div ref={calloutLayerRef} aria-hidden="true" className="callouts">
          {closest.map((row) => {
            const protein = proteinAt(row);
            const role = protein ? categories[protein.category]?.id : undefined;
            return (
              <span key={row} className="callout" data-testid="callout" data-shown="false">
                <span
                  className="role-dot"
                  style={role ? { background: roleColour(role, roles) } : undefined}
                />
                {protein ? shortName(protein) : ""}
              </span>
            );
          })}
        </div>

        <span className="focus-pin" data-testid="focus-pin" ref={pinRef} aria-hidden="true" hidden>
          {focusedProtein ? shortName(focusedProtein) : ""}
        </span>

        <div ref={reticleRef} aria-hidden="true" hidden={!keyboard} className="map-reticle" />

        <div
          ref={labelRef}
          data-testid="protein-label"
          hidden={labelledProtein === undefined}
          className="protein-card"
        >
          {labelledProtein ? (
            <>
              <p className="protein-card-symbol">{shortName(labelledProtein)}</p>
              {labelledProtein.name ? <p>{labelledProtein.name}</p> : null}
              {labelledRole ? (
                <p className="protein-card-role">
                  <span
                    className="role-dot"
                    style={{ background: roleColour(labelledRole.id, [labelledRole.id]) }}
                  />
                  {labelledRole.label}
                </p>
              ) : null}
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
      <div className="map-tools floating-panel" data-cover="tools">
        <IconButton
          label="Zoom in"
          className="map-zoom"
          onClick={() => atlasRef.current?.zoomAround(1.6, motion())}
        >
          <PlusIcon />
        </IconButton>
        <IconButton
          label="Zoom out"
          className="map-zoom"
          onClick={() => atlasRef.current?.zoomAround(1 / 1.6, motion())}
        >
          <MinusIcon />
        </IconButton>
        <IconButton label="Show every protein" onClick={() => atlasRef.current?.fit(motion())}>
          <WholeMapIcon />
        </IconButton>
      </div>
    </>
  );
}
