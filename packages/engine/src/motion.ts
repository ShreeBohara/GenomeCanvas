import { type Camera, cameraPath, easeInOut, type Viewport } from "./camera.js";

export interface MoveOptions {
  /** Jump instead of moving, when the system asks for reduced motion. */
  readonly reducedMotion: boolean;
  /** How long the move takes, in milliseconds; the engine's default when left out. */
  readonly durationMs?: number;
}

// Motion explains and stays under 400 ms (plan section 3.6, rule 6; ADR 13).
export const MOVE_MS = 360;
// A step from the keyboard or a button is short: a held key repeats it.
export const STEP_MS = 200;
export const FADE_MS = 200;

/** Ease out: a move that takes over from another starts at speed instead of from rest. */
export function easeOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/**
 * Progress from 0 to 1 over `durationMs`. The clock starts on the first frame
 * that reads it, not when the motion is asked for: a page busy rendering, or a
 * tab in the background, must not use up the motion before it is seen.
 */
export function timeline(durationMs: number): (now: number) => number {
  let started = Number.NaN;
  return (now) => {
    if (Number.isNaN(started)) started = now;
    return durationMs > 0 ? Math.min(1, Math.max(0, (now - started) / durationMs)) : 1;
  };
}

export interface Flight {
  readonly to: Camera;
  /** Where the camera is at `now`: exactly `to` once the flight has arrived. */
  step(now: number): { readonly camera: Camera; readonly arrived: boolean };
}

/** The camera's journey from `from` to `to` over `durationMs`. */
export function flight(
  from: Camera,
  to: Camera,
  viewport: Viewport,
  durationMs: number,
  ease: (t: number) => number = easeInOut,
): Flight {
  const path = cameraPath(from, to, viewport);
  const progress = timeline(durationMs);
  return {
    to,
    step(now) {
      const t = progress(now);
      // The last step lands on the target itself, not on a value computed toward it.
      return t >= 1 ? { camera: to, arrived: true } : { camera: path(ease(t)), arrived: false };
    },
  };
}
