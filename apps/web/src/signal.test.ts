import { describe, expect, it } from "vitest";
import { signal } from "./signal.js";

describe("signal", () => {
  it("tells its listeners only when the value changes, and stops when asked", () => {
    const counts = signal<readonly number[]>([], (a, b) => a.join() === b.join());
    let told = 0;
    const stop = counts.subscribe(() => {
      told += 1;
    });
    counts.set([1, 2]);
    counts.set([1, 2]);
    expect(told).toBe(1);
    counts.set([1, 3]);
    expect(told).toBe(2);
    stop();
    counts.set([0, 0]);
    expect(told).toBe(2);
    expect(counts.get()).toEqual([0, 0]);
  });
});
