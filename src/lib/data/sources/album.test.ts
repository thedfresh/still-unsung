import { describe, expect, it } from "vitest";
import { isAlbumKind } from "./album";

describe("isAlbumKind", () => {
  it("is true for the kind album only", () => {
    expect(isAlbumKind("album")).toBe(true);
    for (const kind of ["show recording", "compilation", "book", "", null, undefined]) expect(isAlbumKind(kind)).toBe(false);
  });
});
