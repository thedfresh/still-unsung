import { describe, expect, it } from "vitest";
import { PERFORMANCE_COLUMNS, bandSummary, bandTitle, mutedRowLabel, personSummary, songDescription } from "@/lib/data/wording";

const day = (year: number, month: number, dayOfMonth: number) => ({
  dateYear: year,
  dateMonth: month,
  dateDay: dayOfMonth,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
  dateAsWritten: null,
  dateCertainty: "CONFIRMED",
});

describe("Hunter's two pages (item 226)", () => {
  const facts = { totalShows: 2, first: day(1970, 1, 2), last: day(1980, 3, 4), isHunterBand: true, billAct: false };

  it("titles the solo band page and says what it holds, with no word of 'a band'", () => {
    const solo = { ...facts, name: "Robert Hunter", slug: "robert-hunter" };
    expect(bandTitle(solo)).toBe("Robert Hunter, solo");
    const text = bandSummary(solo);
    expect(text).toMatch(/^Shows Robert Hunter played under his own name, alone or with guests\./);
    expect(text).not.toMatch(/a band|own bands/);
  });

  it("leaves another band's words alone", () => {
    expect(bandTitle({ name: "Roadhog", slug: "roadhog" })).toBe("Roadhog");
    expect(bandSummary({ ...facts, name: "Roadhog", slug: "roadhog" })).toMatch(/^Roadhog is one of Robert Hunter's own bands\./);
  });

  it("words the person page differently from the solo page", () => {
    const person = personSummary({ ...facts, name: "Robert Hunter", slug: "robert-hunter", instruments: ["guitar"], asMember: 1, asGuest: 1 });
    expect(person).toMatch(/^Every show Robert Hunter played in the archive, with every band/);
    expect(person).not.toBe(bandSummary({ ...facts, name: "Robert Hunter", slug: "robert-hunter" }));
    expect(personSummary({ ...facts, name: "Jane Doe", slug: "jane-doe", instruments: ["bass"], asMember: 2, asGuest: 0 })).toMatch(/^Jane Doe plays bass\./);
  });
});

describe("the song page's description and muted rows (HSA-658)", () => {
  const show = (month: number) => ({ id: 1, slug: null, date: day(1978, month, 1) }) as never;
  const work = { title: "Test Song", kind: "song", credits: [], traditional: false };

  it("gives the count and the first and last dates besides the lead", () => {
    const text = songDescription(work, { total: 2, first: show(1), last: show(4) });
    expect(text).toMatch(/^“Test Song” is a song\. The archive documents it in 2 setlists, from /);
    expect(songDescription(work, { total: 0, first: null, last: null })).toBe("“Test Song” is a song.");
  });

  it("labels a muted row by what it was, and a counted play not at all", () => {
    expect([mutedRowLabel({ kind: "fragment" }), mutedRowLabel({ kind: "aborted" }), mutedRowLabel({ kind: "played" })]).toEqual(["fragment", "aborted start", null]);
    expect(PERFORMANCE_COLUMNS).not.toHaveProperty("notes");
  });
});
