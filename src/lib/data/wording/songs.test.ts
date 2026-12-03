import { describe, expect, it } from "vitest";
import type { PublicCredit } from "@/lib/data/public/work-types";
import { creditView } from "@/lib/data/wording";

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
