import { describe, expect, it } from "vitest";
import type { PublicCredit } from "@/lib/data/public/work-types";
import {
  FINAL_LABEL,
  FIRST_LABEL,
  ONLY_LABEL,
  GAP_NOTE,
  PERSON_FACT_LABELS,
  SETLIST_COUNT_NOTE,
  SONG_FACT_LABELS,
  SONG_LIST_WORDS,
  creditView,
  onePerformanceHeading,
  performanceNotes,
  playsText,
  setlistsText,
  songSummary,
  uncountedRowsText,
} from "@/lib/data/wording";
import { usualWorkKindId } from "@/lib/data/wording/songs";

let nextId = 1;

function credit(kind: PublicCredit["kind"], role: string, name: string, over: Partial<PublicCredit> = {}): PublicCredit {
  return { id: (nextId += 1), kind, role, name, certainty: "CONFIRMED", partOnly: false, ...over };
}


describe("creditView (item 67)", () => {

  it("adds 'credited as' where the printed credit differs", () => {
    const view = creditView([
      credit("ATTRIBUTED", "words", "Jane Writer"),
      credit("AS_CREDITED", "words", "Jane Writer"),
      credit("AS_CREDITED", "words", "John Player"),
    ]);
    expect(view.creditedAs).toEqual([{ role: "Words", names: "Jane Writer and John Player" }]);
  });

  it("joins the words and the music when the same people have both, in any order", () => {
    const both = [
      credit("ATTRIBUTED", "words", "Jane Writer"),
      credit("ATTRIBUTED", "words", "John Player"),
      credit("ATTRIBUTED", "music", "John Player"),
      credit("ATTRIBUTED", "music", "Jane Writer"),
      credit("ATTRIBUTED", "arrangement", "Jane Writer"),
    ];
    expect(creditView(both).main).toEqual([
      { role: "Words and Music", names: "Jane Writer and John Player" },
      { role: "Arrangement", names: "Jane Writer" },
    ]);
  });

  it("keeps two lines when the people, or the doubt about them, differ", () => {
    const roles = (music: PublicCredit[]) => creditView([credit("ATTRIBUTED", "words", "Jane Writer"), ...music]).main.map((line) => line.role);
    expect(roles([credit("ATTRIBUTED", "music", "John Player")])).toEqual(["Words", "Music"]);
    expect(roles([credit("ATTRIBUTED", "music", "Jane Writer"), credit("ATTRIBUTED", "music", "John Player")])).toEqual(["Words", "Music"]);
    expect(roles([credit("ATTRIBUTED", "music", "Jane Writer", { certainty: "POSSIBLE" })])).toEqual(["Words", "Music"]);
  });
});

describe("the song page's key facts and one-row heading (HSA-664)", () => {
  it("says how many listed shows do not count, and what they are", () => {
    expect(uncountedRowsText(6, [])).toBeNull();
    expect(uncountedRowsText(2, ["quote", "fragment", "fragment", "quote"])).toBe("2 performances, 4 more as a fragment or quote");
    expect(uncountedRowsText(1, ["fragment"])).toBe("1 performance, 1 more as a fragment");
    expect(uncountedRowsText(5, ["soundcheck", "fragment", "studio session", "aborted"])).toBe("5 performances, 4 more that do not count: aborted starts, fragments, soundchecks, studio sessions");
    expect(uncountedRowsText(5, ["studio session"])).toBe("5 performances, 1 more that does not count: studio session");
    expect(uncountedRowsText(0, ["fragment", "quote"])).toBe("No performance that counts, 2 as a fragment or quote");
    expect(uncountedRowsText(0, ["fragment", "soundcheck"])).toBe("No performance that counts, 2 that do not count: fragments, soundchecks");
  });

  it("heads one counted row 'Performed once', and one row that does not count by its kind", () => {
    expect(onePerformanceHeading({ kind: "played" })).toBe("Performed once");
    expect(onePerformanceHeading({ kind: "studio session" })).toBe("Studio session only");
    expect(onePerformanceHeading({ kind: "aborted" })).toBe("Aborted start only");
  });
});

describe("the performance table's words", () => {
  it("marks a song played once as only, never first or final, and words a heard row", () => {
    expect(performanceNotes({ kind: "played", mark: "only" })).toEqual(["Only documented performance"]);
    expect(performanceNotes({ kind: "aborted", mark: null })).toEqual(["aborted start"]);
    expect(performanceNotes({ kind: "played", mark: null })).toEqual([]);
  });
});

describe("the song page's summary", () => {
  const show = (month: number) => ({ id: 1, slug: null, date: { dateYear: 1978, dateMonth: month, dateDay: 1 } }) as never;

  it("counts documented setlists, not shows, and has no sentence about what the work is", () => {
    const summary = songSummary({ title: "Test Song" }, { total: 2, first: show(1), last: show(4) });
    expect(summary).toContain("The archive documents “Test Song” in 2 setlists, from ");
    expect(summary).not.toContain(" is a ");
    expect(songSummary({ title: "Test Song" }, { total: 1, first: show(1), last: show(1) })).toContain("in one setlist, on ");
    const summer = { id: 1, slug: null, date: { dateYear: 1963, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: "Summer 1963", dateCertainty: "CONFIRMED" } } as never;
    expect(songSummary({ title: "Test Song" }, { total: 1, first: summer, last: summer })).toContain("in one setlist, in Summer 1963.");
    const possible = { id: 1, slug: null, date: { dateYear: 1961, dateMonth: 7, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "POSSIBLE" } } as never;
    expect(songSummary({ title: "Test Song" }, { total: 1, first: possible, last: possible })).toContain("in one setlist, possibly in July 1961.");
    expect(songSummary({ title: "Test Song" }, { total: 0, first: null, last: null })).toBe("The archive documents no performance of “Test Song” yet.");
  });
});

describe("the documented wording (HSA-442)", () => {
  it("uses one term for firsts, lasts, counts and gaps", () => {
    expect(SONG_FACT_LABELS).toMatchObject({
      played: "Documented performances",
      first: "First documented performance",
      last: "Last documented performance",
      only: "Only documented performance",
    });
    expect([FIRST_LABEL, FINAL_LABEL, ONLY_LABEL]).toEqual(["First documented performance", "Last documented performance", "Only documented performance"]);
    expect(GAP_NOTE).toBe("Gap: setlists since the last time");
  });

  it("counts plays as documented setlists", () => {
    expect(playsText(42)).toBe("Documented in 42 setlists");
    expect(playsText(1)).toBe("Documented in 1 setlist");
    expect(setlistsText(3)).toBe("3 documented setlists");
    expect(setlistsText(1)).toBe("1 documented setlist");
    expect(SETLIST_COUNT_NOTE).toContain("documented setlist");
    expect(Object.values(SONG_LIST_WORDS).every((words) => words.toLowerCase().includes("documented"))).toBe(true);
  });

  it("hedges the labels of the person page", () => {
    expect([PERSON_FACT_LABELS.shows, PERSON_FACT_LABELS.first, PERSON_FACT_LABELS.last, PERSON_FACT_LABELS.only]).toEqual([
      "Documented shows",
      "First documented appearance",
      "Last documented appearance",
      "Only documented appearance",
    ]);
  });
});

describe("the kind a new work takes (HSA-401)", () => {
  it("is the song kind wherever it is in the list, else the first kind, else none", () => {
    expect(usualWorkKindId([{ id: 4, name: "poem" }, { id: 9, name: "Song" }])).toBe(9);
    expect(usualWorkKindId([{ id: 4, name: "poem" }, { id: 7, name: "suite" }])).toBe(4);
    expect(usualWorkKindId([])).toBeNull();
  });
});
