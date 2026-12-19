import { describe, expect, it } from "vitest";
import type { Camera } from "./camera.js";
import { easeInOut } from "./camera.js";
import { easeOut, flight, timeline } from "./motion.js";

const viewport = { width: 800, height: 600 };
const from: Camera = { cx: 0, cy: 0, zoom: 10 };
const to: Camera = { cx: 3.3, cy: -1.7, zoom: 61.7 };

describe("a flight", () => {
  it("starts where the camera is and ends exactly at its target, not near it", () => {
    const move = flight(from, to, viewport, 360);
    expect(move.step(1000)).toEqual({ camera: from, arrived: false });
    const end = move.step(1360);
    expect(end.arrived).toBe(true);
    expect(end.camera).toBe(to);
    // Every later frame stays there.
    expect(move.step(5000).camera).toBe(to);
  });

  it("shows the target itself in the frame that arrives, whenever the frames fall", () => {
    for (const interval of [16.7, 33.3, 47]) {
      const move = flight(from, to, viewport, 360);
      let now = 500;
      let step = move.step(now);
      while (!step.arrived) {
        now += interval;
        step = move.step(now);
      }
      expect(step.camera).toBe(to);
    }
  });

  it("passes through the frames in between", () => {
    const move = flight(from, to, viewport, 360);
    move.step(0);
    const zooms = [90, 180, 270].map((t) => move.step(t).camera.zoom);
    expect(zooms[0]).toBeGreaterThan(from.zoom);
    expect(zooms[2]).toBeLessThan(to.zoom);
    expect(zooms).toEqual([...zooms].sort((a, b) => a - b));
  });

  it("counts its time from the first frame that shows it, not from when it was asked for", () => {
    const move = flight(from, to, viewport, 360);
    // Asked for at 0, but the first frame comes a second later: it has not arrived.
    expect(move.step(1000).arrived).toBe(false);
    expect(move.step(1359).arrived).toBe(false);
    expect(move.step(1360).arrived).toBe(true);
  });
});

describe("timing", () => {
  it("runs from 0 to 1 over the duration, and is done at once when it has none", () => {
    const progress = timeline(200);
    expect(progress(50)).toBe(0);
    expect(progress(150)).toBe(0.5);
    expect(progress(400)).toBe(1);
    expect(timeline(0)(123)).toBe(1);
  });

  it("eases out from speed, faster than ease in and out at the start", () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.2)).toBeGreaterThan(easeInOut(0.2));
    for (let i = 0; i < 10; i++) expect(easeOut((i + 1) / 10)).toBeGreaterThan(easeOut(i / 10));
  });
});
