import { describe, expect, it } from "vitest";
import { frameLoop } from "./frame-loop.js";

/** Animation frames that run only when the test says so. */
function frames() {
  const queue = new Map<number, FrameRequestCallback>();
  let next = 1;
  return {
    schedule: (run: FrameRequestCallback) => {
      const handle = next++;
      queue.set(handle, run);
      return handle;
    },
    unschedule: (handle: number) => {
      queue.delete(handle);
    },
    pending: () => queue.size,
    run(now: number) {
      const runs = [...queue.values()];
      queue.clear();
      for (const run of runs) run(now);
    },
  };
}

describe("the frame loop", () => {
  it("asks for no frame until something asks for one", () => {
    const clock = frames();
    const loop = frameLoop(() => false, clock.schedule, clock.unschedule);
    expect(clock.pending()).toBe(0);
    expect(loop.ticks).toBe(0);
  });

  it("answers any number of requests with one frame", () => {
    const clock = frames();
    const loop = frameLoop(() => false, clock.schedule, clock.unschedule);
    loop.request();
    loop.request();
    loop.request();
    expect(clock.pending()).toBe(1);
    clock.run(16);
    expect(loop.ticks).toBe(1);
  });

  it("stops asking for frames as soon as a frame has nothing more to do", () => {
    const clock = frames();
    let left = 3;
    const loop = frameLoop(() => left-- > 0, clock.schedule, clock.unschedule);
    loop.request();
    for (let i = 0; i < 10; i++) clock.run(16 * i);
    // Three frames with more to do, then the one that found nothing.
    expect(loop.ticks).toBe(4);
    expect(clock.pending()).toBe(0);
  });

  it("leaves a request made during a frame to what that frame returns", () => {
    const clock = frames();
    const loop = frameLoop(
      () => {
        loop.request();
        return false;
      },
      clock.schedule,
      clock.unschedule,
    );
    loop.request();
    clock.run(16);
    expect(clock.pending()).toBe(0);
  });

  it("drops a frame it was asked for when cancelled", () => {
    const clock = frames();
    const loop = frameLoop(() => true, clock.schedule, clock.unschedule);
    loop.request();
    loop.cancel();
    expect(clock.pending()).toBe(0);
    clock.run(16);
    expect(loop.ticks).toBe(0);
  });
});
