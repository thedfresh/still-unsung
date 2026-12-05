import { describe, expect, it } from "vitest";
import type { PublicCredit } from "@/lib/data/public/work-types";
import { creditView, playSummaryLines } from "@/lib/data/wording";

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
});
