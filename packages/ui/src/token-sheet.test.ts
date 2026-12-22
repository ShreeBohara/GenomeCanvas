import { describe, expect, it } from "vitest";
import { withoutComments } from "./token-sheet.js";

describe("withoutComments", () => {
  it("removes each comment and keeps what is between them", () => {
    expect(withoutComments("a /* one */ b /* two\nlines */ c")).toBe("a  b  c");
    expect(withoutComments("/**/x/***/y/* /* */z */")).toBe("xyz */");
    expect(withoutComments("no comment at all")).toBe("no comment at all");
  });

  it("drops a comment left open, as a browser does", () => {
    expect(withoutComments("a /* never closed --gc-x: 1;")).toBe("a ");
    expect(withoutComments("a /*/ b")).toBe("a ");
  });

  // Code scanning's hostile input. In one pass this takes milliseconds; a pattern
  // that looks ahead from every opening would need minutes and time the test out.
  it("does not slow with many comments opened and none closed", () => {
    expect(withoutComments(`x/*${"a/*".repeat(60_000)}`)).toBe("x");
  });
});
