import { describe, expect, it } from "vitest";
import { eventLabel, placeLine, placeNameUsed, recordCard, showDateLine, showTitle, type ChainPlace } from "@/lib/data/labels";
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

  it("matches whole words only: NY is not inside Sunny", () => {
    expect(text("Sunny Hall", chain(["NY", "region"]))).toBe("Sunny Hall, NY");
  });

  it("keeps the country when no region is in the line", () => {
    expect(text("The Venue", chain(["Paris", "city"], ["France", "country"]))).toBe("The Venue, Paris, France");
  });

  it("is empty when the show has no public name, so a private place shows nothing", () => {
    expect(placeLine(null, null, chain(["Providence", "city"]))).toEqual([]);
  });

  it("gives each part its slug, so each place can link to its page", () => {
    expect(placeLine("Lupo's", "lupos", chain(["Providence", "city"]))).toEqual([
      { name: "Lupo's", slug: "lupos" },
      { name: "Providence", slug: "providence" },
    ]);
  });
});

describe("placeNameUsed", () => {
  const flag = (isPublic: boolean) => ({ entity: { isPublic } });
  it("uses the name the show carries", () => {
    expect(placeNameUsed({ placeNameId: 1, placeName: { name: "Old Name", ...flag(true) }, place: { ...flag(true), names: [{ name: "New Name" }] } })).toBe("Old Name");
  });
  it("uses the latest name of the place when the show carries none", () => {
    expect(placeNameUsed({ placeNameId: null, placeName: null, place: { ...flag(true), names: [{ name: "New Name" }] } })).toBe("New Name");
  });
  it("gives nothing for a private name or a private place", () => {
    expect(placeNameUsed({ placeNameId: 1, placeName: { name: "Old Name", ...flag(false) }, place: { ...flag(true), names: [] } })).toBeNull();
    expect(placeNameUsed({ placeNameId: null, placeName: null, place: { ...flag(false), names: [{ name: "New Name" }] } })).toBeNull();
  });
});

describe("showTitle and showDateLine", () => {
  const date = { dateYear: 1980, dateMonth: 2, dateDay: 28, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" };
  it("titles a show with its performer and place line", () => {
    expect(showTitle({ band: null, placeLine: [{ name: "Lupo's" }, { name: "Providence" }] })).toBe("Robert Hunter at Lupo's, Providence");
    expect(showTitle({ band: { name: "Roadhog" }, placeLine: [] })).toBe("Roadhog");
  });
  it("writes the date line with the place and its doubt", () => {
    expect(showDateLine({ date, placeName: "Lupo's", placeCertainty: "PROBABLE" })).toBe("February 28, 1980, Lupo's (probable)");
    expect(showDateLine({ date, placeName: null, placeCertainty: "CONFIRMED" })).toBe("February 28, 1980");
  });
});

describe("eventLabel", () => {
  it("adds the year of the show to the event name", () => {
    expect(eventLabel({ eventName: "Furthur Festival", dateYear: 1997 })).toBe("Furthur Festival 1997");
  });
  it("keeps a name that holds a year, and gives nothing without an event", () => {
    expect(eventLabel({ eventName: "Festival 1997", dateYear: 1997 })).toBe("Festival 1997");
    expect(eventLabel({ eventName: null, dateYear: 1997 })).toBeNull();
  });
});

describe("recordCard", () => {
  it("links a public record by its path from the addresses module", () => {
    expect(recordCard("Place", { label: "Providence", slug: "providence" })).toEqual({ label: "Providence", href: "/places/providence" });
  });
  it("gives a label and no path for a record with no slug, no page or no public name", () => {
    expect(recordCard("Place", { label: "Providence", slug: null }).href).toBeNull();
    expect(recordCard("Recording", { label: "FM", slug: "fm" }).href).toBeNull();
    expect(recordCard("Place", { label: null, slug: "x" })).toEqual({ label: "Not public", href: null });
  });
});
