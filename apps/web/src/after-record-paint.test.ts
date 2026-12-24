import { afterEach, expect, it, vi } from "vitest";
import { afterRecordPaint } from "./after-record-paint.js";

afterEach(() => vi.unstubAllGlobals());
it("gives the core record one frame and can cancel before or after it", () => {
  let id = 0;
  const queued = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    queued.set(++id, fn);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => queued.delete(n));
  const nextFrame = () => {
    const batch = Array.from(queued.values());
    queued.clear();
    for (const fn of batch) fn(0);
  };
  const read = vi.fn();
  afterRecordPaint(read)();
  nextFrame();
  nextFrame();
  expect(read).not.toHaveBeenCalled();
  const cancel = afterRecordPaint(read);
  nextFrame();
  cancel();
  nextFrame();
  expect(read).not.toHaveBeenCalled();
  afterRecordPaint(read);
  nextFrame();
  expect(read).not.toHaveBeenCalled();
  nextFrame();
  expect(read).toHaveBeenCalledOnce();
});
