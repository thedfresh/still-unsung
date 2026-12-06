import { describe, expect, it } from "vitest";
import { convertWords, variantDescriptionOf, whichTimeOnlyWords } from "./rendition-variant";

// HSA-374: how turning a rendition into a variant reads. Invented data only.

describe("whichTimeOnlyWords", () => {
  it("words which time in a sentence: first to tenth, then numbers", () => {
    expect(whichTimeOnlyWords(1)).toBe("(the first time only)");
    expect(whichTimeOnlyWords(2)).toBe("(the second time only)");
    expect(whichTimeOnlyWords(10)).toBe("(the tenth time only)");
    expect(whichTimeOnlyWords(11)).toBe("(the 11th time only)");
    expect(whichTimeOnlyWords(22)).toBe("(the 22nd time only)");
  });
});

describe("variantDescriptionOf", () => {
  it("adds which time to the rendition's description, once", () => {
    expect(variantDescriptionOf(" sings the chorus slower ", 2)).toBe("sings the chorus slower (the second time only)");
    expect(variantDescriptionOf("sings the chorus slower (the second time only)", 2)).toBe("sings the chorus slower (the second time only)");
    expect(variantDescriptionOf("sings the chorus slower", null)).toBe("sings the chorus slower");
    expect(variantDescriptionOf("", 3)).toBe("(the third time only)");
  });
});

describe("convertWords", () => {
  it("names a new variant or the existing one", () => {
    expect(convertWords(null)).toMatch(/^The save makes the variant on this row and removes the rendition\./);
    expect(convertWords("Test change")).toMatch(/^The save ticks Variant "Test change" on this row/);
  });
});
