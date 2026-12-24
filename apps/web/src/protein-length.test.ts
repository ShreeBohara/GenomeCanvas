import { describe, expect, it } from "vitest";
import { compareLengths } from "./protein-length.js";

describe("sequence length in the selected edition", () => {
  const records = [19, 10, 20, 10].map((length) => ({ length }));
  it("includes all records and the selected row among ties", () => {
    expect(compareLengths(records, 10)).toEqual({ shorter: 0, equal: 2, longer: 2, total: 4 });
    expect(compareLengths(records, 20)).toEqual({ shorter: 3, equal: 1, longer: 0, total: 4 });
  });
  it("recomputes counts when the edition changes", () => {
    expect(compareLengths([...records, { length: 1 }, { length: 19 }], 19)).toEqual({
      shorter: 3,
      equal: 2,
      longer: 1,
      total: 6,
    });
  });
});
