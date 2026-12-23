import type { Atlas, WorldPoint } from "./atlas.js";
import type { Camera } from "./camera.js";
import { actionForKey, glideSpeed } from "./keys.js";
import { STEP_MS } from "./motion.js";

export interface ControlsOptions {
  /** Read on every gesture, so a change to the system setting takes effect at once. */
  readonly reducedMotion: () => boolean;
  /**
   * A click or a tap chose the protein at that place: its row, or -1 where
   * there is none. The second press of a double click or tap zooms instead.
   */
  readonly onSelect?: (row: number) => void;
  /**
   * The second press of a double click or tap: the map zooms about the first
   * press instead, so what that press chose can be taken back.
   */
  readonly onZoomInstead?: () => void;
  readonly onLeave?: () => void;
  /** The place plus and minus zoom about; the middle of what is uncovered without one. */
  readonly zoomAbout?: () => WorldPoint | undefined;
}

interface Tracked {
  x: number;
  y: number;
}

interface Press {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly type: string;
  /** The map position under the press, and the camera then, before a selection moved it. */
  readonly world: WorldPoint;
  readonly camera: Camera;
  dragging: boolean;
}

interface Tap {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly type: string;
  readonly world: WorldPoint;
  readonly camera: Camera;
}

/** A press that moves further than this, in CSS pixels, is a drag of the map, not a click. */
export const TAP_SLOP = 4;
/** Two taps within this time and reach are a double tap. */
export const DOUBLE_TAP_MS = 500;
const DOUBLE_TAP_REACH: Readonly<Record<string, number>> = { mouse: 8, pen: 16, touch: 32 };
export const DOUBLE_TAP_ZOOM = 2;

/**
 * Drag to pan, wheel or pinch to zoom toward the pointer, click or tap to
 * choose a protein, double click or double tap to zoom in about that place,
 * arrows and plus and minus from the keyboard, and 0 to show everything. A
 * mouse or pen over the map tells the engine where it is, and the engine finds
 * the protein under it. Returns a function that removes every listener.
 */
export function attachControls(
  element: HTMLElement,
  atlas: Atlas,
  options: ControlsOptions,
): () => void {
  const pointers = new Map<number, Tracked>();
  let velocity = { x: 0, y: 0, t: 0 };
  let glide = 0;
  let press: Press | null = null;
  // A second finger makes the gesture a pinch, never a tap.
  let several = false;
  let lastTap: Tap | null = null;
  // Whether the touch that is ending was a gesture of the map's own.
  let touchHandled = false;

  // Pointer events carry fractions of a pixel; click events are rounded down to
  // whole ones, which at whole-map zoom can be another protein's place.
  const local = (event: { clientX: number; clientY: number }) => {
    const rect = element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const stopGlide = () => {
    if (glide !== 0) cancelAnimationFrame(glide);
    glide = 0;
  };

  const startGlide = () => {
    const speed = Math.hypot(velocity.x, velocity.y);
    if (options.reducedMotion() || speed < 0.05 || performance.now() - velocity.t > 60) return;
    const direction = { x: velocity.x / speed, y: velocity.y / speed };
    const started = performance.now();
    let previous = started;
    const step = (now: number) => {
      const current = glideSpeed(speed, now - started);
      if (current === 0) {
        glide = 0;
        return;
      }
      const dt = now - previous;
      previous = now;
      atlas.panBy(direction.x * current * dt, direction.y * current * dt);
      glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  };

  const tap = (x: number, y: number, type: string, world: WorldPoint, camera: Camera) => {
    const now = performance.now();
    const reach = DOUBLE_TAP_REACH[type] ?? DOUBLE_TAP_REACH.mouse ?? 8;
    if (
      lastTap !== null &&
      lastTap.type === type &&
      now - lastTap.at <= DOUBLE_TAP_MS &&
      Math.hypot(x - lastTap.x, y - lastTap.y) <= reach
    ) {
      // Twice as close about the place the first tap pointed at, from where the
      // map was then: a protein that tap chose stays under the pointer instead
      // of being flown to as well, so a double tap zooms the same everywhere.
      atlas.zoomAround(DOUBLE_TAP_ZOOM, {
        reducedMotion: options.reducedMotion(),
        about: lastTap.world,
        from: lastTap.camera,
      });
      lastTap = null;
      options.onZoomInstead?.();
      return;
    }
    lastTap = { x, y, at: now, type, world, camera };
    options.onSelect?.(atlas.pick(x, y));
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    stopGlide();
    element.setPointerCapture(event.pointerId);
    const at = local(event);
    pointers.set(event.pointerId, at);
    if (pointers.size === 1) {
      several = false;
      press = {
        id: event.pointerId,
        x: at.x,
        y: at.y,
        type: event.pointerType,
        world: atlas.toWorld(at.x, at.y),
        camera: atlas.camera(),
        dragging: false,
      };
    } else {
      several = true;
      atlas.clearPointer();
    }
    velocity = { x: 0, y: 0, t: performance.now() };
  };

  const onPointerMove = (event: PointerEvent) => {
    const at = local(event);
    const tracked = pointers.get(event.pointerId);
    if (tracked === undefined) {
      if (pointers.size === 0 && event.pointerType !== "touch") atlas.setPointer(at.x, at.y);
      return;
    }
    if (pointers.size === 1) {
      if (
        press !== null &&
        !press.dragging &&
        Math.hypot(at.x - press.x, at.y - press.y) > TAP_SLOP
      ) {
        press.dragging = true;
        atlas.clearPointer();
      }
      const dx = at.x - tracked.x;
      const dy = at.y - tracked.y;
      const now = performance.now();
      const dt = Math.max(1, now - velocity.t);
      velocity = { x: dx / dt, y: dy / dt, t: now };
      atlas.panBy(dx, dy);
    } else if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
      if (other !== undefined) {
        const before = Math.hypot(tracked.x - other.x, tracked.y - other.y);
        const after = Math.hypot(at.x - other.x, at.y - other.y);
        if (before > 0) atlas.zoomBy(after / before, (at.x + other.x) / 2, (at.y + other.y) / 2);
      }
    }
    tracked.x = at.x;
    tracked.y = at.y;
  };

  const release = (event: PointerEvent, cancelled: boolean) => {
    if (!pointers.delete(event.pointerId)) return;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    if (pointers.size > 0) return;
    const at = local(event);
    const pressed = press;
    press = null;
    const isTap =
      !cancelled &&
      !several &&
      pressed !== null &&
      pressed.id === event.pointerId &&
      !pressed.dragging &&
      Math.hypot(at.x - pressed.x, at.y - pressed.y) <= TAP_SLOP;
    if (event.pointerType !== "touch" && !cancelled) atlas.setPointer(at.x, at.y);
    touchHandled = event.pointerType === "touch" && !cancelled;
    if (isTap) tap(at.x, at.y, event.pointerType, pressed.world, pressed.camera);
    else startGlide();
  };
  // A browser follows a tap with a click at the same place, after the page has
  // answered the tap. Choosing a protein moves the page (a sheet opens on a
  // phone), so that click would land on whatever moved under the finger: a
  // button or a link the reader never touched. The map has handled the tap, so
  // the click is cancelled.
  const onTouchEnd = (event: TouchEvent) => {
    if (!touchHandled || event.touches.length > 0) return;
    touchHandled = false;
    if (event.cancelable) event.preventDefault();
  };
  const onPointerUp = (event: PointerEvent) => release(event, false);
  const onPointerCancel = (event: PointerEvent) => release(event, true);

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    stopGlide();
    const at = local(event);
    // Lines and pages are turned into pixels so every wheel zooms at a similar rate.
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    // Turning the wheel toward the reader (a positive delta) zooms out, as maps do.
    atlas.zoomBy(Math.exp(-event.deltaY * scale * 0.0015), at.x, at.y);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const action = actionForKey(event.key, event.shiftKey, atlas.viewport());
    if (action === null) return;
    event.preventDefault();
    stopGlide();
    const move = { reducedMotion: options.reducedMotion(), durationMs: STEP_MS };
    if (action.kind === "pan") atlas.moveBy(action.dx, action.dy, move);
    else if (action.kind === "zoom") {
      const about = options.zoomAbout?.();
      atlas.zoomAround(action.factor, about === undefined ? move : { ...move, about });
    } else atlas.fit({ reducedMotion: move.reducedMotion });
  };

  const onPointerLeave = () => {
    if (pointers.size > 0) return;
    atlas.clearPointer();
    options.onLeave?.();
  };

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", onPointerUp);
  element.addEventListener("pointercancel", onPointerCancel);
  element.addEventListener("pointerleave", onPointerLeave);
  element.addEventListener("wheel", onWheel, { passive: false });
  element.addEventListener("touchend", onTouchEnd, { passive: false });
  element.addEventListener("keydown", onKeyDown);

  return () => {
    stopGlide();
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointermove", onPointerMove);
    element.removeEventListener("pointerup", onPointerUp);
    element.removeEventListener("pointercancel", onPointerCancel);
    element.removeEventListener("pointerleave", onPointerLeave);
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("touchend", onTouchEnd);
    element.removeEventListener("keydown", onKeyDown);
  };
}
