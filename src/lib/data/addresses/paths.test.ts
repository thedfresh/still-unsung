import { describe, expect, it } from "vitest";
import { addressOf, pathFor, urlFor } from "./paths";

describe("pathFor", () => {
  it("builds the path of each family from the slug", () => {
    expect(pathFor("Show", "1978-05-23")).toBe("/shows/1978-05-23");
    expect(pathFor("Work", "ripple")).toBe("/songs/ripple");
    expect(pathFor("Place", "olympia-theatre")).toBe("/places/olympia-theatre");
    expect(pathFor("Band", "roadhog")).toBe("/bands/roadhog");
    expect(pathFor("Person", "jane-roe")).toBe("/people/jane-roe");
    expect(pathFor("GuidePage", "getting-started")).toBe("/guides/getting-started");
    expect(pathFor("GuidePage", "about")).toBe("/about");
    expect(pathFor("GuidePage", "credits")).toBe("/credits");
    expect(pathFor("GuidePage", "home")).toBe("/");
    // The tapes page's introduction keeps its slug; the page moved to `/tapes` (HSA-666).
    expect(pathFor("GuidePage", "tapes-wanted")).toBe("/tapes");
  });

  it("gives no link for a type whose page is not built, or a record with no slug", () => {
    expect(pathFor("Source", "x")).toBeNull();
    expect(pathFor("Nonsense", "x")).toBeNull();
    expect(pathFor("Work", null)).toBeNull();
    // The bookkeeping address still exists for a type with a family.
    expect(addressOf("Source", "a-book")).toBe("/sources/a-book");
  });
});

describe("urlFor", () => {
  it("joins the origin and the path", () => {
    expect(urlFor("/songs/ripple", "https://example.org/")).toBe("https://example.org/songs/ripple");
  });
});
