import { describe, expect, it } from "vitest";
import { neighbourName, placeLine, recordCard, setReference, showDateLine, showLabelOf, showReference, showTitle, type ChainPlace } from "@/lib/data/labels";
import type { ShowLabelFacts } from "@/lib/data/labels/show-label";
import { placeLineInside } from "@/lib/data/labels/card";
import { placeLinesIn } from "@/lib/data/labels/place-chain";
import { compareRows, rowLine, type RowFacts } from "@/lib/data/labels/row-line";
import type { TreePlace } from "@/lib/data/places";
import { treeOf } from "@/lib/places/tree";
import { placeLineText } from "@/lib/data/wording";

const chain = (...places: [string, string | null][]): ChainPlace[] => places.map(([name, kind]) => ({ name, slug: name.toLowerCase(), kind }));
const text = (used: string | null, places: ChainPlace[]) => placeLineText(placeLine(used, "used", places));

describe("placeLine", () => {
  it("names the place the show used, then the places above it", () => {
    expect(text("Lupo's Heartbreak Hotel", chain(["Providence", "city"], ["RI", "region"], ["USA", "country"]))).toBe("Lupo's Heartbreak Hotel, Providence, RI");
  });

  it("leaves out a town already named in an earlier part (item 136)", () => {
    expect(text("Laher Hall", chain(["SUNY Oswego", "campus"], ["Oswego", "city"], ["NY", "region"], ["USA", "country"]))).toBe("Laher Hall, SUNY Oswego, NY");
  });
});

describe("placeLineInside", () => {
  const line = [{ name: "The Invented Club", slug: "club" }, { name: "Test Town", slug: "town" }, { name: "TS", slug: "state" }];
  const inside = (...slugs: string[]) => placeLineInside(line, new Set(slugs)).map((part) => part.name);

  it("leaves out the page's own place and the places above it", () => {
    expect(inside("town", "state")).toEqual(["The Invented Club"]);
    expect(inside("state")).toEqual(["The Invented Club", "Test Town"]);
  });

  it("leaves out the state when the line has no town, because the venue's name holds it", () => {
    expect(placeLineInside([{ slug: "test-town-hall" }, { slug: "state" }], new Set(["town", "state"]))).toEqual([{ slug: "test-town-hall" }]);
  });

  it("keeps the whole line for a show at the place itself, and for a place not in the line", () => {
    expect(inside("club", "town", "state")).toHaveLength(3);
    expect(inside("elsewhere")).toHaveLength(3);
  });
});

describe("placeLinesIn", () => {
  // An invented tree: a country, a region, a town and three venues in it. One venue name holds the town.
  const place = (id: number, parentId: number | null, name: string, kind: string, shown = true): TreePlace => ({
    id,
    parentId,
    kind,
    slug: name.toLowerCase().replaceAll(" ", "-"),
    shown,
    name: shown ? name : null,
    mainName: name,
    publicNames: shown && name ? [name] : [],
  });
  const places = treeOf([
    place(1, null, "USA", "country"),
    place(2, 1, "ZZ", "region"),
    place(3, 2, "Testburg", "city"),
    place(10, 3, "Invented Hall", "hall"),
    place(11, 3, "Sample Club", "club"),
    place(12, 3, "Testburg Arena", "arena"),
  ]);
  const show = (id: number, placeId: number, placeName: string) => ({ id, placeId, placeName, placeSlug: `p${placeId}` });

  it("gives three shows at venues in one town three lines with the town, and leaves out a town already in the name", () => {
    const lines = placeLinesIn(places, [show(1, 10, "Invented Hall"), show(2, 11, "Sample Club"), show(3, 12, "Testburg Arena")]);
    expect([1, 2, 3].map((id) => placeLineText(lines.get(id) ?? []))).toEqual(["Invented Hall, Testburg, ZZ", "Sample Club, Testburg, ZZ", "Testburg Arena, ZZ"]);
    expect(lines.get(1)).toEqual([
      { name: "Invented Hall", slug: "p10" },
      { name: "Testburg", slug: "testburg" },
      { name: "ZZ", slug: "zz" },
    ]);
  });

  it("skips a private town and shows its region; a show with no public place has no line", () => {
    const hidden = treeOf([place(1, null, "USA", "country"), place(2, 1, "ZZ", "region"), place(3, 2, "Secret Town", "city", false), place(10, 3, "Invented Hall", "hall")]);
    const lines = placeLinesIn(hidden, [show(1, 10, "Invented Hall"), { id: 2, placeId: null, placeName: null, placeSlug: null }]);
    expect(placeLineText(lines.get(1) ?? [])).toBe("Invented Hall, ZZ");
    expect(lines.get(2)).toEqual([]);
  });
});

describe("showTitle and showDateLine", () => {
  it("titles a show with its performer and place line", () => {
    expect(showTitle({ band: null, placeLine: [{ name: "Lupo's" }, { name: "Providence" }] })).toBe("Robert Hunter at Lupo's, Providence");
    expect(showTitle({ band: { name: "Roadhog" }, placeLine: [] })).toBe("Roadhog");
  });
});

describe("the time qualifier in a show's date line (HSA-490)", () => {
  const row = (timeLabel: string | null): ShowLabelFacts => ({
    id: 1,
    slug: null,
    placeId: null,
    placeNameId: null,
    placeName: null,
    place: null,
    dateYear: 1976,
    dateMonth: 6,
    dateDay: 15,
    dateEndYear: null,
    dateEndMonth: null,
    dateEndDay: null,
    dateAsWritten: null,
    dateCertainty: "CONFIRMED",
    placeCertainty: "CONFIRMED",
    timeLabel,
    scheduledTime: null,
    scheduledTimeCertainty: "POSSIBLE",
  });

  it("prints the label after the date, and the bare date when the show has none", () => {
    expect(showDateLine(showLabelOf(row("Early")))).toBe("June 15, 1976 (Early)");
    expect(showDateLine(showLabelOf(row(null)))).toBe("June 15, 1976");
  });

  it("names a previous or next show by its short date, its label and its place, never a clock time; a year-only show by its year (HSA-567)", () => {
    const named = (facts: ReturnType<typeof row>) => neighbourName(showLabelOf(facts));
    expect(named(row("Late"))).toEqual({ label: "1976-06-15 (Late)", date: "1976-06-15 (Late)", dateDoubt: null, place: null, placeDoubt: null });
    const timed = { scheduledTime: new Date(Date.UTC(1970, 0, 1, 20)), scheduledTimeCertainty: "CONFIRMED" } as const;
    expect(named({ ...row("Early"), ...timed }).date).toBe("1976-06-15 (Early)");
    expect(named({ ...row(null), ...timed }).date).toBe("1976-06-15");
    // A doubt is the "?" mark, never words in the link.
    expect(named({ ...row("Late"), dateCertainty: "POSSIBLE" })).toMatchObject({ date: "1976-06-15 (Late)", dateDoubt: "possible" });
    // A date as written never shows here: the link keeps the list style.
    expect(named({ ...row("Late"), dateAsWritten: "Summer 1976" }).date).toBe("1976-06-15 (Late)");
    const yearOnly = showLabelOf({ ...row(null), dateMonth: null, dateDay: null });
    expect(neighbourName({ ...yearOnly, placeName: "Test Barn" })).toEqual({ label: "1976, Test Barn", date: "1976", dateDoubt: null, place: "Test Barn", placeDoubt: null });
  });
});

describe("recordCard", () => {
  it("gives a label and no path for a record with no slug, no page or no public name", () => {
    expect(recordCard("Place", { label: "Providence", slug: null }).href).toBeNull();
    expect(recordCard("Recording", { label: "FM", slug: "fm" }).href).toBeNull();
    expect(recordCard("Place", { label: null, slug: "x" })).toEqual({ label: "Not public", href: null });
  });
});

describe("the reference an agent's tools take (HSA-355)", () => {
  it("names the show by its slug and ID, and a set by its ID and its show", () => {
    expect(showReference({ id: 3231, slug: "1983-02-22" })).toBe("Show 1983-02-22 · ID 3231");
    expect(showReference({ id: 3231, slug: null })).toBe("Show ID 3231");
    expect(setReference({ id: 4567, position: 2 }, { id: 3231, slug: "1983-02-22" })).toBe("Set ID 4567 (set 2 of Show 1983-02-22 · ID 3231)");
  });
});

describe("rowLine (HSA-367)", () => {
  const show = (day: number, id = 1) => ({ id, slug: null, dateYear: 1981, dateMonth: 3, dateDay: day, scheduledTime: null, orderOnDate: null, timeLabel: null, dateAsWritten: null });
  const facts = (over: Partial<RowFacts> = {}): RowFacts => ({ segmentId: 9, show: show(14), band: "Test Band", setPosition: 1, row: 2, song: "Test Song", ...over });

  it("names a row by date, band and song, or by date, band, set and row", () => {
    expect(rowLine(facts(), "song")).toBe("1981-03-14 · Test Band · Test Song");
    expect(rowLine(facts(), "place")).toBe("1981-03-14 · Test Band · set 1, row 2");
    expect(rowLine(facts({ band: null, song: null }), "song")).toBe("1981-03-14 · [spoken]");
  });

  it("orders rows by the show order, then set and row", () => {
    const rows = [facts({ show: show(15, 2) }), facts({ row: 1 }), facts({ setPosition: 2, row: 1 })];
    expect([...rows].sort(compareRows).map((row) => rowLine(row, "place"))).toEqual([
      "1981-03-14 · Test Band · set 1, row 1",
      "1981-03-14 · Test Band · set 2, row 1",
      "1981-03-15 · Test Band · set 1, row 2",
    ]);
  });
});
