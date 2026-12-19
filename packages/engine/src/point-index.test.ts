import { describe, expect, it } from "vitest";
import { nearestPoint } from "./picking.js";
import { indexPoints } from "./point-index.js";

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Clusters, exact duplicates, points on one line and rows without a position. */
function awkwardPoints(n: number, seed: number): { xs: Float32Array; ys: Float32Array } {
  const random = seeded(seed);
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const kind = random();
    if (kind < 0.05) {
      xs[i] = Number.NaN;
      ys[i] = Number.NaN;
    } else if (kind < 0.15 && i > 0) {
      xs[i] = xs[i - 1] as number;
      ys[i] = ys[i - 1] as number;
    } else if (kind < 0.4) {
      xs[i] = 3 + random() * 0.01;
      ys[i] = -2 + random() * 0.01;
    } else if (kind < 0.5) {
      xs[i] = random() * 40 - 20;
      ys[i] = 7;
    } else {
      xs[i] = random() * 40 - 20;
      ys[i] = random() * 25 - 12;
    }
  }
  return { xs, ys };
}

const chebyshev = (xs: Float32Array, ys: Float32Array, i: number, x: number, y: number) =>
  Math.max(Math.abs((xs[i] as number) - x), Math.abs((ys[i] as number) - y));

describe("indexPoints", () => {
  for (const seed of [1, 2, 3]) {
    const { xs, ys } = awkwardPoints(3000, seed);
    const index = indexPoints(xs, ys);
    const random = seeded(seed + 100);
    const queries = Array.from({ length: 300 }, () => [
      random() * 50 - 25,
      random() * 30 - 15,
      random() < 0.3 ? random() * 0.05 : random() * 6,
    ]) as [number, number, number][];
    queries.push([3.005, -1.995, 0.001], [100, 100, 500], [-60, 0, 1]);

    it(`finds the same nearest point as a scan of every point (seed ${seed})`, () => {
      for (const [x, y, reach] of queries)
        expect(index.nearest(x, y, reach)).toBe(nearestPoint(xs, ys, x, y, reach));
    });

    it(`finds exactly the points within reach and inside a rectangle (seed ${seed})`, () => {
      for (const [x, y, reach] of queries) {
        const found: number[] = [];
        index.forEachWithin(x, y, reach, (i) => found.push(i));
        const expected: number[] = [];
        for (let i = 0; i < xs.length; i++)
          if (Math.hypot((xs[i] as number) - x, (ys[i] as number) - y) <= reach) expected.push(i);
        expect(found.sort((a, b) => a - b)).toEqual(expected);
        const inRect: number[] = [];
        index.forEachInRect(x - reach, y - reach / 2, x + reach, y + reach / 2, (i) =>
          inRect.push(i),
        );
        const rect: number[] = [];
        for (let i = 0; i < xs.length; i++) {
          const px = xs[i] as number;
          const py = ys[i] as number;
          if (px >= x - reach && px <= x + reach && py >= y - reach / 2 && py <= y + reach / 2)
            rect.push(i);
        }
        expect(inRect.sort((a, b) => a - b)).toEqual(rect);
      }
    });

    it(`ranks the nearest points by the larger axis distance, ties by index (seed ${seed})`, () => {
      for (const [x, y] of queries) {
        const skip = Math.floor(random() * xs.length);
        const expected = Array.from(xs.keys())
          .filter((i) => i !== skip && Number.isFinite(xs[i]))
          .map((i) => ({ i, d: chebyshev(xs, ys, i, x, y) }))
          .sort((a, b) => a.d - b.d || a.i - b.i)
          .slice(0, 3)
          .map(({ i }) => i);
        expect(index.nearestChebyshev(x, y, 3, skip)).toEqual(expected);
      }
    });
  }

  it("never returns a point without a position", () => {
    const index = indexPoints(new Float32Array([Number.NaN, 1]), new Float32Array([Number.NaN, 1]));
    expect(index.nearest(0, 0, 100)).toBe(1);
    expect(index.nearestChebyshev(0, 0, 5)).toEqual([1]);
    const within: number[] = [];
    index.forEachWithin(0, 0, 100, (i) => within.push(i));
    expect(within).toEqual([1]);
  });

  it("answers for no points, and for a query without a position", () => {
    const empty = indexPoints(new Float32Array(), new Float32Array());
    expect(empty.nearest(0, 0, 10)).toBe(-1);
    expect(empty.nearestChebyshev(0, 0, 3)).toEqual([]);
    const one = indexPoints(new Float32Array([2]), new Float32Array([2]));
    expect(one.nearest(Number.NaN, 0, 10)).toBe(-1);
    expect(one.nearest(2, 2, 0)).toBe(0);
  });

  it("skips points the caller does not accept", () => {
    const index = indexPoints(new Float32Array([0, 1, 2]), new Float32Array([0, 0, 0]));
    expect(index.nearest(0.1, 0, 5, (i) => i !== 0)).toBe(1);
  });
});
