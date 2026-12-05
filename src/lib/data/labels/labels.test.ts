import { describe, expect, it } from "vitest";
import { eventLabel, placeLine, recordCard, setReference, showReference, showTitle, type ChainPlace } from "@/lib/data/labels";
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

describe("showTitle and showDateLine", () => {
  it("titles a show with its performer and place line", () => {
    expect(showTitle({ band: null, placeLine: [{ name: "Lupo's" }, { name: "Providence" }] })).toBe("Robert Hunter at Lupo's, Providence");
    expect(showTitle({ band: { name: "Roadhog" }, placeLine: [] })).toBe("Roadhog");
  });
});

describe("eventLabel", () => {
  it("adds the year of the show to the event name", () => {
    expect(eventLabel({ eventName: "Furthur Festival", dateYear: 1997 })).toBe("Furthur Festival 1997");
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
