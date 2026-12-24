import { describe, expect, it } from "vitest";
import { slide } from "./region-names.js";

describe("slide", () => {
  it("leaves a name over its region where the screen has room for it", () => {
    expect(slide(180, 100, 6, 369)).toBe(180);
  });

  it("moves a name in from either edge while its region stays under the words", () => {
    // The third largest group on a phone: its name crossed the edge by 37 px.
    expect(slide(30, 134, 6, 369)).toBe(73);
    expect(slide(360, 100, 6, 369)).toBe(319);
  });

  it("does not move a name off the region it names", () => {
    expect(slide(-40, 100, 6, 369)).toBe(-40);
    expect(slide(12, 220, 6, 369)).toBe(116);
    expect(slide(8, 120, 6, 369)).toBe(8);
  });
});
