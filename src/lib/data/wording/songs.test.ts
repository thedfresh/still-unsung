import { describe, expect, it } from "vitest";
import type { PublicCredit, PublicShowLabel } from "@/lib/data/public/work-types";
import { creditView, gapText, playsText, songSummary } from "@/lib/data/wording";

let nextId = 1;

function credit(kind: PublicCredit["kind"], role: string, name: string, over: Partial<PublicCredit> = {}): PublicCredit {
  return { id: (nextId += 1), kind, role, name, certainty: "CONFIRMED", partOnly: false, ...over };
}

function show(year: number, month: number, day: number): PublicShowLabel {
  return {
    id: (nextId += 1),
    slug: null,
    date: { dateYear: year, dateMonth: month, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
    placeName: null,
    placeCertainty: "CONFIRMED",
  };
}

describe("creditView (item 67)", () => {
  it("shows the attributed credits by role, with certainty, and no 'credited as' when the two agree", () => {
    const view = creditView([
      credit("ATTRIBUTED", "words", "Jane Writer"),
      credit("ATTRIBUTED", "music", "John Player", { certainty: "PROBABLE" }),
      credit("AS_CREDITED", "words", "Jane Writer"),
      credit("AS_CREDITED", "music", "John Player"),
    ]);
    expect(view.main).toEqual([
      { role: "Words", names: "Jane Writer" },
      { role: "Music", names: "John Player (probable)" },
    ]);
    expect(view.creditedAs).toEqual([]);
  });

  it("adds 'credited as' where the printed credit differs", () => {
    const view = creditView([
      credit("ATTRIBUTED", "words", "Jane Writer"),
      credit("AS_CREDITED", "words", "Jane Writer"),
      credit("AS_CREDITED", "words", "John Player"),
    ]);
    expect(view.creditedAs).toEqual([{ role: "Words", names: "Jane Writer and John Player" }]);
  });

  it("uses the printed credit when nothing is attributed, and marks a credit for one part", () => {
    const view = creditView([credit("AS_CREDITED", "arrangement", "Jane Writer", { partOnly: true })]);
    expect(view).toEqual({ main: [{ role: "Arrangement", names: "Jane Writer (for one part)" }], mainIsCredited: true, creditedAs: [] });
  });
});

describe("songSummary", () => {
  const work = { title: "Test Tune", kind: "song", credits: [credit("ATTRIBUTED", "words", "Jane Writer"), credit("ATTRIBUTED", "music", "John Player")], traditional: false };

  it("says who wrote it and how many shows the archive records, first to last", () => {
    expect(songSummary(work, { total: 3, first: show(1978, 5, 23), last: show(1980, 1, 2) })).toBe(
      "“Test Tune” is a song by Jane Writer and John Player. The archive records it at 3 shows, from May 23, 1978 to January 2, 1980.",
    );
  });

  it("handles one show, no show, an instrumental and a traditional work", () => {
    const once = show(1978, 5, 23);
    expect(songSummary(work, { total: 1, first: once, last: once })).toContain("at one show, on May 23, 1978.");
    expect(songSummary({ ...work, kind: "instrumental", credits: [] }, { total: 0, first: null, last: null })).toBe(
      "“Test Tune” is an instrumental. The archive records no performance of it yet.",
    );
    expect(songSummary({ ...work, traditional: true }, { total: 0, first: null, last: null })).toContain("is a song, traditional.");
  });
});

describe("gapText and playsText", () => {
  it("words the gap and the count", () => {
    expect(gapText(null)).toBe("First time in the archive");
    expect(gapText(0)).toBe("Gap: none (also played at the show before)");
    expect(gapText(1)).toBe("Gap: 1 show");
    expect(gapText(12)).toBe("Gap: 12 shows");
    expect(playsText(0)).toBe("Never played");
    expect(playsText(1)).toBe("Played at 1 show");
    expect(playsText(4)).toBe("Played at 4 shows");
  });
});
