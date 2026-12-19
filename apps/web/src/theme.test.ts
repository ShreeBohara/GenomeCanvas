import { describe, expect, it } from "vitest";
import { parseTheme, toggledTheme } from "./theme.js";

describe("toggledTheme", () => {
  it("switches to the other theme and keeps it while it differs from the system", () => {
    expect(toggledTheme("light", "light")).toEqual({ theme: "dark", kept: "dark" });
    expect(toggledTheme("dark", "dark")).toEqual({ theme: "light", kept: "light" });
  });

  it("forgets the choice once it matches the system again, so the system leads", () => {
    expect(toggledTheme("dark", "light")).toEqual({ theme: "light", kept: null });
    expect(toggledTheme("light", "dark")).toEqual({ theme: "dark", kept: null });
  });
});

describe("parseTheme", () => {
  it("accepts only the two themes", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("sepia")).toBeNull();
    expect(parseTheme(null)).toBeNull();
  });
});
