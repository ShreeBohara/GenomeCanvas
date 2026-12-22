import { describe, expect, it } from "vitest";
import { functionSentence } from "./function-sentence.js";

describe("functionSentence", () => {
  it("takes the first sentence and leaves its citations to the protein's page", () => {
    expect(
      functionSentence("Binds DNA (PubMed:11025664, PubMed:12524540). Also acts in repair."),
    ).toBe("Binds DNA.");
  });

  it("keeps a statement that is one sentence, and one without a full stop", () => {
    expect(functionSentence("Regulates Ca(2+) channels, e.g. in muscle.")).toBe(
      "Regulates Ca(2+) channels, e.g. in muscle.",
    );
    expect(functionSentence("Unknown")).toBe("Unknown");
  });
});
