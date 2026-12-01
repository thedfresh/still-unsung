import { describe, expect, it } from "vitest";
import type { PublicPersonRow } from "@/lib/data/public/band-types";
import { isPlainPersonList, pagePersonRows, personListHref, personSortName, PEOPLE_PER_PAGE } from "./person-list";

const row = (id: number, name: string, shows: number, sortName = name): PublicPersonRow & { sortName: string } => ({
  id,
  slug: `p-${id}`,
  name,
  instruments: [],
  bands: [],
  shows,
  sortName,
});

describe("personSortName", () => {
  it("puts the last name first, and keeps a name with no parts whole", () => {
    expect(personSortName("Jane Roe", "Jane", "Roe")).toBe("Roe Jane");
    expect(personSortName("Audience", null, null)).toBe("Audience");
    expect(personSortName("Cher", null, "Cher")).toBe("Cher");
  });
});

describe("pagePersonRows", () => {
  const rows = [row(1, "Jane Roe", 5, "Roe Jane"), row(2, "Al Adams", 9, "Adams Al"), row(3, "Bo Baker", 5, "Baker Bo")];

  it("sorts by name, or by shows with the name as the tie-break, and drops the sort key", () => {
    expect(pagePersonRows(rows, { sort: "name", page: 1 }).rows.map((r) => r.id)).toEqual([2, 3, 1]);
    const byShows = pagePersonRows(rows, { sort: "shows", page: 1 });
    expect(byShows.rows.map((r) => r.id)).toEqual([2, 3, 1]);
    expect("sortName" in byShows.rows[0]!).toBe(false);
  });

  it("cuts pages and keeps the page in range", () => {
    const many = Array.from({ length: PEOPLE_PER_PAGE + 1 }, (_, i) => row(i, `Name ${String(i).padStart(3, "0")}`, 0));
    const second = pagePersonRows(many, { sort: "name", page: 2 });
    expect(second.rows).toHaveLength(1);
    expect(second.pages).toBe(2);
    expect(pagePersonRows(many, { sort: "name", page: 9 }).page).toBe(2);
  });
});

describe("personListHref", () => {
  it("leaves the defaults out", () => {
    expect(personListHref({ q: "", sort: "name", who: "musicians", page: 1 })).toBe("/people");
    expect(personListHref({ q: "ann", sort: "shows", who: "all", page: 2 })).toBe("/people?q=ann&sort=shows&who=all&page=2");
  });

  it("marks only a list with no search as plain", () => {
    expect(isPlainPersonList({ q: "", sort: "name", who: "all", page: 3 })).toBe(true);
    expect(isPlainPersonList({ q: "a", sort: "name", who: "musicians", page: 1 })).toBe(false);
  });
});
