import { describe, expect, it } from "vitest";
import { recedeGreys, roleColour } from "./role-colours.js";

const ids = ["enzyme", "other", "not_classified"];
const colours = {
  palette: ["#298df1", "#646464", "#000000"],
  outline: "#111111",
  highlight: "#222222",
};

describe("recedeGreys", () => {
  it("draws the grey classes halfway to the field and leaves the roles alone", () => {
    const { palette, outline } = recedeGreys(colours, ids, [], "#ffffff");
    expect(palette).toEqual(["#298df1", "#b2b2b2", "#808080"]);
    expect(outline).toBe("#111111");
  });

  it("draws a grey class in full when a reader asks for it", () => {
    expect(recedeGreys(colours, ids, ["other"], "#ffffff").palette[1]).toBe("#646464");
    expect(roleColour("other", ["other"])).toBe("var(--gc-class-other)");
    expect(roleColour("other")).toContain("color-mix");
    expect(roleColour("enzyme")).toBe("var(--gc-class-enzyme)");
  });
});
