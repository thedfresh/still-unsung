import { describe, expect, it } from "vitest";
import { pathFor, urlFor } from "./paths";

describe("pathFor", () => {
  it("builds the path of each family from the slug", () => {
    expect(pathFor("Show", "1978-05-23")).toBe("/shows/1978-05-23");
    expect(pathFor("Work", "ripple")).toBe("/songs/ripple");
    expect(pathFor("Place", "olympia-theatre")).toBe("/places/olympia-theatre");
    expect(pathFor("Band", "roadhog")).toBe("/bands/roadhog");
    expect(pathFor("Person", "jane-roe")).toBe("/people/jane-roe");
    expect(pathFor("Source", "a-book")).toBe("/sources/a-book");
    expect(pathFor("GuidePage", "getting-started")).toBe("/guides/getting-started");
  });
  it("gives null with no slug or no family", () => {
    expect(pathFor("Show", null)).toBeNull();
    expect(pathFor("Show", "")).toBeNull();
    expect(pathFor("Segment", "x")).toBeNull();
    expect(pathFor("toString", "x")).toBeNull();
  });
});

describe("urlFor", () => {
  it("joins the origin and the path", () => {
    expect(urlFor("/songs/ripple", "https://example.org/")).toBe("https://example.org/songs/ripple");
  });
});
