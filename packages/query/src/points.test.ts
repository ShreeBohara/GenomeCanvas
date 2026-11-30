import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ReleaseError } from "./errors.js";
import { decodePoints, isPlaced, pointsByteLength } from "./points.js";
import { encodePoints, fromHex } from "./test-utils.js";

// The worked examples in docs/formats/points-v1.md, shared with forge's Python tests.
interface Vectors {
  valid: {
    why: string;
    hex: string;
    rows: [number | null, number | null, number][];
    placed: number;
  }[];
  invalid: { why: string; hex: string; code: string }[];
}
const VECTORS: Vectors = JSON.parse(
  readFileSync(new URL("../../protocol/vectors/points-v1.json", import.meta.url), "utf8"),
);
const WORKED_EXAMPLE = (VECTORS.valid[0] as Vectors["valid"][number]).hex;

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof ReleaseError) return error.code;
    throw error;
  }
  throw new Error("expected a ReleaseError");
}

describe("decodePoints", () => {
  it.each(VECTORS.valid.map((v) => [v.why, v] as const))(
    "decodes the shared vector: %s",
    (_, v) => {
      const points = decodePoints(fromHex(v.hex), { rowCount: v.rows.length, categoryCount: 4 });
      expect(points.count).toBe(v.rows.length);
      expect(points.placedCount).toBe(v.placed);
      v.rows.forEach(([x, y, c], i) => {
        expect(isPlaced(points, i)).toBe(x !== null);
        if (x === null) {
          expect(points.x[i]).toBeNaN();
          expect(points.y[i]).toBeNaN();
        } else {
          expect(points.x[i]).toBe(x);
          expect(points.y[i]).toBe(y);
        }
        expect(points.category[i]).toBe(c);
      });
    },
  );

  it.each(VECTORS.invalid.map((v) => [v.why, v] as const))(
    "refuses the shared vector: %s",
    (_, v) => {
      expect(codeOf(() => decodePoints(fromHex(v.hex)))).toBe(v.code);
    },
  );

  it("has at least the cases the specification names", () => {
    expect(VECTORS.invalid.map((v) => v.code)).toEqual(
      expect.arrayContaining(["half_placed", "non_finite", "unsupported_version"]),
    );
  });

  it("reads the arrays without copying the file", () => {
    const buffer = fromHex(WORKED_EXAMPLE);
    const points = decodePoints(buffer);
    expect(points.x.buffer).toBe(buffer);
    expect(points.category.buffer).toBe(buffer);
  });

  it("rejects a file shorter than the header", () => {
    expect(codeOf(() => decodePoints(fromHex(WORKED_EXAMPLE).slice(0, 15)))).toBe("truncated");
  });

  it("rejects a file cut off inside the data", () => {
    const whole = fromHex(WORKED_EXAMPLE);
    expect(whole.byteLength).toBe(pointsByteLength(2));
    expect(codeOf(() => decodePoints(whole.slice(0, whole.byteLength - 1)))).toBe("truncated");
  });

  it("rejects bytes after the last category", () => {
    const longer = new Uint8Array(pointsByteLength(2) + 1);
    longer.set(new Uint8Array(fromHex(WORKED_EXAMPLE)));
    expect(codeOf(() => decodePoints(longer.buffer))).toBe("trailing_bytes");
  });

  it("rejects a wrong magic number", () => {
    expect(codeOf(() => decodePoints(encodePoints([[0, 0, 0]], { magic: "GCPX" })))).toBe(
      "bad_magic",
    );
  });

  it("rejects a header length other than 16, and a non-zero reserved field", () => {
    const buffer = fromHex(WORKED_EXAMPLE);
    new DataView(buffer).setUint16(6, 20, true);
    expect(codeOf(() => decodePoints(buffer))).toBe("malformed_header");
    const other = fromHex(WORKED_EXAMPLE);
    new DataView(other).setUint32(12, 1, true);
    expect(codeOf(() => decodePoints(other))).toBe("malformed_header");
  });

  it("rejects a row count that disagrees with the manifest", () => {
    expect(codeOf(() => decodePoints(fromHex(WORKED_EXAMPLE), { rowCount: 3 }))).toBe(
      "row_count_mismatch",
    );
  });

  it("rejects a placed count that disagrees with the manifest", () => {
    expect(codeOf(() => decodePoints(fromHex(WORKED_EXAMPLE), { placedCount: 2 }))).toBe(
      "inconsistent",
    );
  });

  it("rejects infinity with or without the other coordinate", () => {
    expect(codeOf(() => decodePoints(encodePoints([[0, Number.NEGATIVE_INFINITY, 0]])))).toBe(
      "non_finite",
    );
    expect(codeOf(() => decodePoints(encodePoints([[Number.POSITIVE_INFINITY, null, 0]])))).toBe(
      "half_placed",
    );
  });

  it("rejects a category the manifest does not list, placed or not", () => {
    expect(codeOf(() => decodePoints(fromHex(WORKED_EXAMPLE), { categoryCount: 3 }))).toBe(
      "bad_category",
    );
  });
});
