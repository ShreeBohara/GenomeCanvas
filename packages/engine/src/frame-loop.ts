export interface FrameLoop {
  /** Ask for a frame. Any number of requests before it runs share it. */
  request(): void;
  cancel(): void;
  /** Frames run so far, drawn or not: an idle map runs none. */
  readonly ticks: number;
}

/**
 * Runs `tick` on an animation frame only when one was asked for, and again
 * only while `tick` says it has more to do. Nothing is scheduled otherwise, so
 * a map at rest costs nothing between frames.
 */
export function frameLoop(
  tick: (now: number) => boolean,
  schedule: (run: FrameRequestCallback) => number = (run) => requestAnimationFrame(run),
  unschedule: (handle: number) => void = (handle) => cancelAnimationFrame(handle),
): FrameLoop {
  let handle = 0;
  let ticks = 0;
  let running = false;
  const run = (now: number) => {
    handle = 0;
    ticks += 1;
    running = true;
    let more = false;
    try {
      more = tick(now);
    } finally {
      running = false;
    }
    // A request made during the tick is answered by what the tick returns.
    if (more && handle === 0) handle = schedule(run);
  };
  return {
    request() {
      if (running || handle !== 0) return;
      handle = schedule(run);
    },
    cancel() {
      if (handle !== 0) unschedule(handle);
      handle = 0;
    },
    get ticks() {
      return ticks;
    },
  };
}
