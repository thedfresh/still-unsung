import { describe, expect, it } from "vitest";
import type { PublicPlaceRow } from "@/lib/data/public/place-types";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import { isPlainPlaceList, pagePlaceRows, PLACES_PER_PAGE, placeListHref } from "./place-list";

const row = (id: number, name: string, shows: number): PublicPlaceRow => ({ id, slug: `p-${id}`, name, kind: "hall", shows, town: null, region: null });

describe("pagePlaceRows", () => {
  const rows = [row(1, "The Fillmore", 5), row(2, "Avalon", 9), row(3, "Capitol", 9)];
  it("sorts by name with the leading article ignored", () => {
    expect(pagePlaceRows(rows, { sort: "name", page: 1 }).rows.map((one) => one.name)).toEqual(["Avalon", "Capitol", "The Fillmore"]);
  });
  it("sorts by the most shows, then by name", () => {
    expect(pagePlaceRows(rows, { sort: "shows", page: 1 }).rows.map((one) => one.name)).toEqual(["Avalon", "Capitol", "The Fillmore"]);
  });
  it("cuts a page and clamps a page that is too high", () => {
    const many = Array.from({ length: PLACES_PER_PAGE + 5 }, (_, i) => row(i, `Venue ${String(i).padStart(4, "0")}`, 0));
    const second = pagePlaceRows(many, { sort: "name", page: 2 });
    expect([second.rows.length, second.pages, second.total]).toEqual([5, 2, PLACES_PER_PAGE + 5]);
    expect(pagePlaceRows(many, { sort: "name", page: 99 }).page).toBe(2);
  });
});

describe("the address of a view", () => {
  it("leaves defaults out", () => {
    expect(placeListHref({})).toBe("/places");
    expect(placeListHref({ q: "hall", sort: "shows", page: 2 })).toBe("/places?q=hall&sort=shows&page=2");
    expect(placeListHref({ sort: "name", page: 1 })).toBe("/places");
  });
  it("falls back to defaults for a bad value", () => {
    expect(placeListParamsSchema.parse({ sort: "bad", page: "x" })).toMatchObject({ sort: "name", page: 1 });
  });
  it("indexes only the list with no search", () => {
    expect(isPlainPlaceList(placeListParamsSchema.parse({}))).toBe(true);
    expect(isPlainPlaceList(placeListParamsSchema.parse({ q: "hall" }))).toBe(false);
  });
});
