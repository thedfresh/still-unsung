import { describe, expect, it } from "vitest";
import { backToIndex, indexParams, performanceHref, recordFromIndexHref, recordIndexOf, searchParamsOf, stepHref } from "./admin-index";

// HSA-502: the addresses between an index and the records it opens. The filters, sort and page go
// to the record and back, and `at` names the record the index scrolls to.

describe("recordIndexOf", () => {
  it.each([
    ["/admin/shows/12", "/admin/shows", 12],
    ["/admin/works/5", "/admin/works", 5],
    ["/admin/works/5/lyrics", "/admin/works", 5],
    ["/admin/places/7", "/admin/places", 7],
  ])("finds the index of %s", (path, index, id) => {
    expect(recordIndexOf(path)).toEqual({ index, id });
  });

  it.each(["/admin/shows", "/admin/works", "/admin/lists/set-types", "/admin/changes/9/undo", "/admin/works/new"])("finds none for %s", (path) => {
    expect(recordIndexOf(path)).toBeNull();
  });
});

describe("indexParams", () => {
  it("keeps the Shows index's filters, sort and page, and drops a show page's own params and the delete", () => {
    const params = new URLSearchParams("q=1980&group=roadhog&year=1980&sort=newest&page=2&notPublic=1&status=CANCELED&place=4&row=abc&show=1&deleted=9&at=3");
    expect(indexParams("/admin/shows", params).toString()).toBe("q=1980&group=roadhog&year=1980&sort=newest&page=2&notPublic=1&status=CANCELED&place=4");
  });

  it("keeps a catalogue index's search, kind, Public, sort and page, and drops empty values", () => {
    const params = new URLSearchParams("q=&type=city&notPublic=1&sort=recent&page=3&new=1&declare=1");
    expect(indexParams("/admin/places", params).toString()).toBe("type=city&notPublic=1&sort=recent&page=3");
  });
});

describe("recordFromIndexHref", () => {
  it("gives the record the index's params, so it knows the result order", () => {
    expect(recordFromIndexHref("/admin/shows/12", "/admin/shows", new URLSearchParams("group=solo&year=1985&at=4"))).toBe("/admin/shows/12?group=solo&year=1985");
    expect(recordFromIndexHref("/admin/bands/2", "/admin/bands", new URLSearchParams(""))).toBe("/admin/bands/2");
  });
});

describe("backToIndex", () => {
  it("opens the index with the record's filters, sort and page, and the record as `at`", () => {
    expect(backToIndex("/admin/shows/12", new URLSearchParams("group=solo&year=1985&sort=newest&page=2&row=abc"))).toEqual({
      href: "/admin/shows?group=solo&year=1985&sort=newest&page=2&at=12",
      label: "Back to Shows",
    });
  });

  it("names the index in the top bar's words, from a lyric page too", () => {
    expect(backToIndex("/admin/works/5/lyrics", new URLSearchParams("q=ripple"))).toEqual({ href: "/admin/works?q=ripple&at=5", label: "Back to Songs" });
    expect(backToIndex("/admin/places/7", new URLSearchParams())).toEqual({ href: "/admin/places?at=7", label: "Back to Places" });
  });

  it("gives nothing on a page that is not a record of an index", () => {
    expect(backToIndex("/admin/shows", new URLSearchParams("q=1980"))).toBeNull();
    expect(backToIndex("/admin/changes/pending/3", new URLSearchParams())).toBeNull();
  });
});

describe("stepHref (HSA-516)", () => {
  it("keeps the index's params, with the page that holds the record", () => {
    const params = new URLSearchParams("year=1980&sort=newest&page=1&row=abc");
    expect(stepHref("/admin/shows/7", "/admin/shows", params, 50, 50)).toBe("/admin/shows/7?year=1980&sort=newest&page=2");
    expect(stepHref("/admin/shows/7", "/admin/shows", new URLSearchParams("year=1980&page=2"), 49, 50)).toBe("/admin/shows/7?year=1980");
  });

  it("gives the bare path when the index has no params, on a lyric page too", () => {
    expect(stepHref("/admin/works/5/lyrics", "/admin/works", new URLSearchParams("declare=1"), 3, 50)).toBe("/admin/works/5/lyrics");
  });
});

describe("searchParamsOf", () => {
  it("keeps the first value of a param given twice, and leaves out a missing one", () => {
    expect(searchParamsOf({ year: "1980", q: ["a", "b"], page: undefined }).toString()).toBe("year=1980&q=a");
  });
});

describe("performanceHref (HSA-535)", () => {
  it("opens a performance in the song's panel and keeps the index's params; null goes back to About", () => {
    const params = new URLSearchParams("q=ripple&sort=recent&play=40");
    expect(performanceHref("/admin/works/5", params, 41)).toBe("/admin/works/5?q=ripple&sort=recent&play=41");
    expect(performanceHref("/admin/works/5", params, null)).toBe("/admin/works/5?q=ripple&sort=recent");
    expect(performanceHref("/admin/works/5", new URLSearchParams("play=40"), null)).toBe("/admin/works/5");
  });
});
