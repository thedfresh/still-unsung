import { describe, expect, it } from "vitest";
import type { PublicCredit } from "@/lib/data/public/work-types";
import { creditView, gapCellText, performanceNotes, playSummaryLines, songSummary } from "@/lib/data/wording";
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
});

describe("playSummaryLines (P8)", () => {
  it("gives the layers, the debut, and a first heard line when the song was heard before it was played", () => {
    expect(
      playSummaryLines({ timesPlayed: 84, segmentCount: 102, heardCount: 1, debut: "2002-08-03", last: "2014-05-01", firstHeard: { date: "1978-09-22", how: "fragment" } }),
    ).toEqual([
      "Played at 84 shows, in 102 segments, and once more heard only (a fragment, quote, tease or soundcheck).",
      "Debut: 2002-08-03. Last played: 2014-05-01.",
      "First heard as a fragment, 1978-09-22.",
    ]);
    const plain = playSummaryLines({ timesPlayed: 2, segmentCount: 2, heardCount: 0, debut: "1978-01-01", last: "1978-04-01", firstHeard: { date: "1978-01-01", how: "played" } });
    expect(plain).toEqual(["Played at 2 shows.", "Debut: 1978-01-01. Last played: 1978-04-01."]);
  });

  it("prints one line with the only label for a song played once", () => {
    const once = playSummaryLines({ timesPlayed: 1, segmentCount: 1, heardCount: 0, debut: "1978-01-01", last: "1978-01-01", firstHeard: { date: "1978-01-01", how: "played" } });
    expect(once).toEqual(["Played at 1 show.", "Only documented performance: 1978-01-01."]);
  });

  it("leaves out the dates, and a count that adds nothing, when the fact tiles show them (P10)", () => {
    const facts = { timesPlayed: 2, segmentCount: 3, heardCount: 0, debut: "1978-01-01", last: "1978-04-01", firstHeard: { date: "1977-01-01", how: "fragment" } };
    expect(playSummaryLines(facts, { dates: false })).toEqual(["Played at 2 shows, in 3 segments.", "First heard as a fragment, 1977-01-01."]);
    expect(playSummaryLines({ ...facts, segmentCount: 2, firstHeard: null }, { dates: false })).toEqual([]);
  });
});

describe("the performance table's words (P10)", () => {
  it("marks a song played once as only, never first or final, and words a heard row", () => {
    expect(performanceNotes({ kind: "played", probable: false, mark: "only" })).toEqual(["Only documented performance"]);
    expect(performanceNotes({ kind: "played", probable: true, mark: "final" })).toEqual(["Final documented performance", "probably played"]);
    expect(performanceNotes({ kind: "aborted", probable: false, mark: null })).toEqual(["aborted start"]);
    expect(performanceNotes({ kind: "played", probable: false, mark: null })).toEqual([]);
    expect([gapCellText(null), gapCellText(0), gapCellText(12)]).toEqual(["—", "0", "12"]);
  });
});

describe("the song page's summary", () => {
  const show = (month: number) => ({ id: 1, slug: null, date: { dateYear: 1978, dateMonth: month, dateDay: 1 } }) as never;

  it("counts the shows and has no sentence about what the work is", () => {
    const summary = songSummary({ title: "Test Song" }, { total: 2, first: show(1), last: show(4) });
    expect(summary).toContain("at 2 shows");
    expect(summary).not.toContain(" is a ");
    expect(songSummary({ title: "Test Song" }, { total: 0, first: null, last: null })).toBe("The archive records no performance of “Test Song” yet.");
  });
});

describe("the kind a new work takes (HSA-401)", () => {
  it("is the song kind wherever it is in the list, else the first kind, else none", () => {
    expect(usualWorkKindId([{ id: 4, name: "poem" }, { id: 9, name: "Song" }])).toBe(9);
    expect(usualWorkKindId([{ id: 4, name: "poem" }, { id: 7, name: "suite" }])).toBe(4);
    expect(usualWorkKindId([])).toBeNull();
  });
});
