import { describe, expect, it } from "vitest";
import type { PublicCredit } from "@/lib/data/public/work-types";
import {
  FINAL_LABEL,
  FIRST_LABEL,
  ONLY_LABEL,
  PERFORMANCES_INTRO,
  PERSON_FACT_LABELS,
  SETLIST_COUNT_NOTE,
  SONG_FACT_LABELS,
  SONG_LIST_WORDS,
  creditView,
  gapCellText,
  performanceNotes,
  playSummaryLines,
  playsText,
  setlistsText,
  songSummary,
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

describe("playSummaryLines", () => {
  it("gives the layers, the debut, and a first heard line when the song was heard before it was played", () => {
    expect(
      playSummaryLines({ timesPlayed: 84, segmentCount: 102, heardCount: 1, debut: "2002-08-03", last: "2014-05-01", firstHeard: { date: "1978-09-22", how: "fragment" } }),
    ).toEqual([
      "Documented in 84 setlists, in 102 segments, and once more not counted (a fragment, quote, tease, soundcheck, studio session or interview).",
      "First documented performance: 2002-08-03. Last documented performance: 2014-05-01.",
      "First heard as a fragment, 1978-09-22.",
    ]);
    const plain = playSummaryLines({ timesPlayed: 2, segmentCount: 2, heardCount: 0, debut: "1978-01-01", last: "1978-04-01", firstHeard: { date: "1978-01-01", how: "played" } });
    expect(plain).toEqual(["Documented in 2 setlists.", "First documented performance: 1978-01-01. Last documented performance: 1978-04-01."]);
  });

  it("prints one line with the only label for a song played once", () => {
    const once = playSummaryLines({ timesPlayed: 1, segmentCount: 1, heardCount: 0, debut: "1978-01-01", last: "1978-01-01", firstHeard: { date: "1978-01-01", how: "played" } });
    expect(once).toEqual(["Documented in 1 setlist.","Only documented performance: 1978-01-01."]);
  });

  it("leaves out the dates, and a count that adds nothing, when the fact tiles show them", () => {
    const facts = { timesPlayed: 2, segmentCount: 3, heardCount: 0, debut: "1978-01-01", last: "1978-04-01", firstHeard: { date: "1977-01-01", how: "fragment" } };
    expect(playSummaryLines(facts, { dates: false })).toEqual(["Documented in 2 setlists, in 3 segments.", "First heard as a fragment, 1977-01-01."]);
    expect(playSummaryLines({ ...facts, timesPlayed: 0, debut: null, last: null })).toEqual(["No documented whole performance. First heard as a fragment, 1977-01-01."]);
    expect(playSummaryLines({ ...facts, segmentCount: 2, firstHeard: null }, { dates: false })).toEqual([]);
  });
});

describe("the performance table's words", () => {
  it("marks a song played once as only, never first or final, and words a heard row", () => {
    expect(performanceNotes({ kind: "played", mark: "only" })).toEqual(["Only documented performance"]);
    expect(performanceNotes({ kind: "aborted", mark: null })).toEqual(["aborted start"]);
    expect(performanceNotes({ kind: "played", mark: null })).toEqual([]);
    expect([gapCellText(null), gapCellText(0), gapCellText(12)]).toEqual(["—", "0", "12"]);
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
    expect(PERFORMANCES_INTRO).toContain("shows with a documented setlist since the last documented performance");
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
