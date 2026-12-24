import { afterEach, describe, expect, it, vi } from "vitest";
import type { Atlas, MoveOptions, WorldPoint } from "./atlas.js";
import type { Camera } from "./camera.js";
import { attachControls, DOUBLE_TAP_MS } from "./controls.js";
import { STEP_MS } from "./motion.js";

type Listener = (event: object) => void;

/** The parts of an element the controls use, with events sent by hand. */
function surface() {
  const listeners = new Map<string, Listener>();
  const captured = new Set<number>();
  const element = {
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
  };
  const send = (type: string, event: object) => listeners.get(type)?.({ ...event });
  const pointer = (type: string, x: number, y: number, pointerType = "mouse", id = 1) =>
    send(type, { button: 0, pointerId: id, pointerType, clientX: x + 10, clientY: y + 20 });
  return {
    element: element as unknown as HTMLElement,
    listeners,
    send,
    click(x: number, y: number, pointerType = "mouse") {
      pointer("pointerdown", x, y, pointerType);
      pointer("pointerup", x, y, pointerType);
    },
    pointer,
  };
}

/** An atlas that records what the controls ask of it. */
function recorder() {
  const calls: { name: string; args: unknown[] }[] = [];
  let camera: Camera = { cx: 1, cy: 2, zoom: 3 };
  const record =
    (name: string, result?: unknown) =>
    (...args: unknown[]) => {
      calls.push({ name, args });
      return result;
    };
  const atlas = {
    camera: () => camera,
    viewport: () => ({ width: 800, height: 600 }),
    toWorld: (x: number, y: number): WorldPoint => ({ x: x / 100, y: y / 100 }),
    pick: record("pick", 42),
    setPointer: record("setPointer"),
    clearPointer: record("clearPointer"),
    panBy: record("panBy"),
    zoomBy: record("zoomBy"),
    moveBy: record("moveBy"),
    zoomAround: record("zoomAround"),
    fit: record("fit"),
  };
  return {
    atlas: atlas as unknown as Atlas,
    calls,
    named: (name: string) => calls.filter((c) => c.name === name).map((c) => c.args),
    moveCamera(next: Camera) {
      camera = next;
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the map's controls", () => {
  it("zooms in when the wheel turns away from the reader, and out toward them", () => {
    const page = surface();
    const map = recorder();
    attachControls(page.element, map.atlas, { reducedMotion: () => true });
    const wheel = (deltaY: number) =>
      page.send("wheel", { deltaY, deltaMode: 0, clientX: 60, clientY: 80, preventDefault() {} });
    wheel(-120);
    wheel(120);
    const [[inFactor, ix, iy], [outFactor]] = map.named("zoomBy") as [
      [number, number, number],
      [number, number, number],
    ];
    expect(inFactor).toBeGreaterThan(1);
    expect(outFactor).toBeLessThan(1);
    // About the place under the pointer, in the map's own coordinates.
    expect([ix, iy]).toEqual([50, 60]);
  });

  it("chooses the protein under a click, where the engine says it is", () => {
    const page = surface();
    const map = recorder();
    const chosen: number[] = [];
    attachControls(page.element, map.atlas, {
      reducedMotion: () => true,
      onSelect: (row) => chosen.push(row),
    });
    page.click(30.5, 40.25);
    expect(map.named("pick")).toEqual([[30.5, 40.25]]);
    expect(chosen).toEqual([42]);
  });

  it("cancels the click a browser sends after a tap, which would land on what the tap moved", () => {
    const page = surface();
    const map = recorder();
    const chosen: number[] = [];
    attachControls(page.element, map.atlas, {
      reducedMotion: () => true,
      onSelect: (row) => chosen.push(row),
    });
    const touchEnd = () => {
      let cancelled = false;
      page.send("touchend", {
        touches: [],
        cancelable: true,
        preventDefault: () => {
          cancelled = true;
        },
      });
      return cancelled;
    };
    page.click(30, 40, "touch");
    expect(chosen).toEqual([42]);
    expect(touchEnd()).toBe(true);
    // Only the touch the map answered: a later one it never saw keeps its click.
    expect(touchEnd()).toBe(false);
    // A mouse press has no touch to end.
    page.click(30, 40, "mouse");
    expect(touchEnd()).toBe(false);
  });

  it("drags the map instead of choosing when the press moves", () => {
    const page = surface();
    const map = recorder();
    const chosen: number[] = [];
    attachControls(page.element, map.atlas, {
      reducedMotion: () => true,
      onSelect: (row) => chosen.push(row),
    });
    page.pointer("pointerdown", 100, 100);
    page.pointer("pointermove", 112, 95);
    page.pointer("pointerup", 112, 95);
    expect(chosen).toEqual([]);
    expect(map.named("panBy")).toEqual([[12, -5]]);
  });

  it("zooms twice as close about the first press of a double click, from where the map was", () => {
    const page = surface();
    const map = recorder();
    const chosen: number[] = [];
    const takeBack = vi.fn();
    attachControls(page.element, map.atlas, {
      reducedMotion: () => false,
      onSelect: (row) => chosen.push(row),
      onZoomInstead: takeBack,
    });
    const before = map.atlas.camera();
    page.click(200, 100);
    expect(takeBack).not.toHaveBeenCalled();
    // The first click's choice set the camera moving toward a protein.
    map.moveCamera({ cx: 9, cy: 9, zoom: 9 });
    page.click(202, 101);
    expect(chosen).toEqual([42]);
    // The host is told, so that a double click chooses nothing.
    expect(takeBack).toHaveBeenCalledOnce();
    const [[factor, options]] = map.named("zoomAround") as [
      [number, MoveOptions & { about: WorldPoint; from: Camera }],
    ];
    expect(factor).toBe(2);
    expect(options).toEqual({ reducedMotion: false, about: { x: 2, y: 1 }, from: before });
  });

  it("treats two clicks far apart in time or place as two choices", () => {
    const page = surface();
    const map = recorder();
    const chosen: number[] = [];
    attachControls(page.element, map.atlas, {
      reducedMotion: () => true,
      onSelect: (row) => chosen.push(row),
    });
    const now = vi.spyOn(performance, "now");
    now.mockReturnValue(1000);
    page.click(200, 100);
    now.mockReturnValue(1000 + DOUBLE_TAP_MS + 1);
    page.click(200, 100);
    now.mockReturnValue(1100 + DOUBLE_TAP_MS);
    page.click(240, 100);
    expect(chosen).toEqual([42, 42, 42]);
    expect(map.named("zoomAround")).toEqual([]);
  });

  it("reaches further for a second tap of a finger than of a mouse", () => {
    const page = surface();
    const map = recorder();
    attachControls(page.element, map.atlas, { reducedMotion: () => true });
    page.click(100, 100, "touch");
    page.click(120, 110, "touch");
    expect(map.named("zoomAround")).toHaveLength(1);
    page.click(300, 300);
    page.click(320, 310);
    expect(map.named("zoomAround")).toHaveLength(1);
  });

  it("moves in short animated steps from the keyboard, and jumps under reduced motion", () => {
    const page = surface();
    const map = recorder();
    let reduced = false;
    attachControls(page.element, map.atlas, { reducedMotion: () => reduced });
    const key = (key: string) => page.send("keydown", { key, preventDefault() {} });
    key("ArrowRight");
    reduced = true;
    key("ArrowRight");
    key("+");
    key("0");
    const [[, , animated], [, , jumped]] = map.named("moveBy") as [
      [number, number, MoveOptions],
      [number, number, MoveOptions],
    ];
    expect(animated).toEqual({ reducedMotion: false, durationMs: STEP_MS });
    expect(jumped.reducedMotion).toBe(true);
    expect(map.named("zoomAround")[0]?.[1]).toEqual({ reducedMotion: true, durationMs: STEP_MS });
    expect(map.named("fit")).toEqual([[{ reducedMotion: true }]]);
  });

  it("zooms from the keyboard about the place it is given, and otherwise about the middle", () => {
    const page = surface();
    const map = recorder();
    let about: WorldPoint | undefined = { x: 3, y: 4 };
    attachControls(page.element, map.atlas, {
      reducedMotion: () => true,
      zoomAbout: () => about,
    });
    page.send("keydown", { key: "+", preventDefault() {} });
    about = undefined;
    page.send("keydown", { key: "+", preventDefault() {} });
    const [[, held], [, middle]] = map.named("zoomAround") as [[number, object], [number, object]];
    expect(held).toMatchObject({ about: { x: 3, y: 4 } });
    expect(middle).not.toHaveProperty("about");
  });

  it("tells the engine where a mouse is, but not a finger, and when it leaves", () => {
    const page = surface();
    const map = recorder();
    attachControls(page.element, map.atlas, { reducedMotion: () => true });
    page.pointer("pointermove", 15.5, 25.5);
    page.pointer("pointermove", 50, 50, "touch");
    page.send("pointerleave", {});
    expect(map.named("setPointer")).toEqual([[15.5, 25.5]]);
    expect(map.named("clearPointer")).toEqual([[]]);
  });

  it("removes every listener it added", () => {
    const page = surface();
    const detach = attachControls(page.element, recorder().atlas, { reducedMotion: () => true });
    expect(page.listeners.size).toBeGreaterThan(0);
    detach();
    expect(page.listeners.size).toBe(0);
  });
});
