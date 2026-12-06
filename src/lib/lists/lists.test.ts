import { describe, expect, it } from "vitest";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";
import { PEOPLE_LIST } from "@/lib/people/person-list";
import type { PersonListQuery } from "@/lib/validation/people-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { isPlainList, listHref, pagedHref } from "./address";
import { LIST_CONFIGS } from "./config";
import { cutPage, firstRowNumber } from "./pages";
import { pageOnlyParamsSchema, parseQuery } from "./query";

describe("the editable lists", () => {
  it("has a page for event kinds and none for show-group kinds (item 147)", () => {
    expect(LIST_CONFIGS.find((config) => config.slug === "event-kinds")).toMatchObject({ type: "EventKind", plural: "Event kinds" });
    expect(LIST_CONFIGS.filter((config) => /group/i.test(config.slug + config.type + config.label))).toEqual([]);
  });
});

describe("the list kit", () => {
  it("cuts the last page for a page past the end, and gives an empty list one page", () => {
    expect(cutPage([1, 2, 3, 4, 5], 9, 2)).toEqual({ rows: [5], total: 5, page: 3, pages: 3 });
    expect(cutPage([], 1, 2)).toEqual({ rows: [], total: 0, page: 1, pages: 1 });
  });

  it("numbers a page's first row in the whole list", () => {
    expect([1, 2, 3].map((page) => firstRowNumber(page, 100))).toEqual([1, 101, 201]);
  });

  it("leaves every default value out of an address, in the order of the defaults", () => {
    expect(listHref(PEOPLE_LIST, { q: "", sort: "name", who: "musicians", page: 1 })).toBe("/people");
    expect(listHref(SHOWS_LIST, { ...PLAIN_SHOW_LIST, page: 2, all: true, band: ["roadhog", "guest-appearances"], song: "Box" })).toBe(
      "/shows?band=roadhog&band=guest-appearances&song=Box&all=1&page=2",
    );
    expect(pagedHref("/bands/roadhog", 1, "shows-section")).toBe("/bands/roadhog#shows-section");
    expect(pagedHref("/bands/roadhog", 2, "shows-section")).toBe("/bands/roadhog?page=2#shows-section");
  });

  it("indexes a sorted or paged view, never a searched or filtered one", () => {
    const sorted: PersonListQuery = { q: "", sort: "shows", who: "all", page: 4 };
    const searched: PersonListQuery = { q: "garcia", sort: "name", who: "musicians", page: 1 };
    expect(isPlainList(PEOPLE_LIST, sorted)).toBe(true);
    expect(isPlainList(PEOPLE_LIST, searched)).toBe(false);
    const chosen: ShowListQuery = { ...PLAIN_SHOW_LIST, band: ["roadhog"] };
    expect(isPlainList(SHOWS_LIST, chosen)).toBe(false);
  });

  it("reads the first value of a repeated key, and page 1 for a bad page number", () => {
    expect(parseQuery(pageOnlyParamsSchema, { page: ["3", "7"] })).toEqual({ page: 3 });
    expect(parseQuery(pageOnlyParamsSchema, { page: "-2" })).toEqual({ page: 1 });
    expect(parseQuery(pageOnlyParamsSchema, { page: "lots" })).toEqual({ page: 1 });
  });
});
