import { describe, expect, it } from "vitest";
import { slugValue } from "./slug-edit";

describe("the slug of an editor's update (item 175)", () => {
  it("sends the typed slug, trimmed", () => {
    const problems: string[] = [];
    expect(slugValue({ slug: "  idiots-delight-song " }, problems)).toEqual({ slug: "idiots-delight-song" });
    expect(problems).toEqual([]);
  });

  it("names a slug with the wrong form", () => {
    for (const bad of ["Idiots Delight", "idiots--delight"]) {
      const problems: string[] = [];
      slugValue({ slug: bad }, problems);
      expect(problems).toHaveLength(1);
    }
  });

  it("sends nothing for an empty slug or a draft kept from before the field", () => {
    const problems: string[] = [];
    expect(slugValue({}, problems)).toEqual({});
    expect(slugValue({ slug: " " }, problems)).toEqual({});
    expect(problems).toEqual([]);
  });
});
