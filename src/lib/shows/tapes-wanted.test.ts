import { describe, expect, it } from "vitest";
import { automaticWords, isTapeWanted, tapeWantChoiceWords, TAPES_LISTS, tapesListHref, tapesListOf, type TapeWantChoice, type TapeWantFacts } from "./tapes-wanted";

// HSA-626: every choice × setlist yes/no × recording yes/no × year yes/no, for both lists.
// Invented shows only.

const CHOICES: readonly TapeWantChoice[] = ["AUTOMATIC", "ALWAYS", "NEVER"];
const BOTH = [true, false] as const;

/** The expected answer, written out as the plan log states it, not computed by the rule. */
function expected(list: string, facts: TapeWantFacts): boolean {
  if (facts.choice === "ALWAYS") return true;
  if (facts.choice === "NEVER") return false;
  if (list === "setlist") return facts.hasSetlist && !facts.hasRecording;
  return (facts.hasSetlist || facts.hasYear) && !facts.hasRecording;
}

const CASES = CHOICES.flatMap((choice) => BOTH.flatMap((hasSetlist) => BOTH.flatMap((hasRecording) => BOTH.map((hasYear): TapeWantFacts => ({ choice, hasSetlist, hasRecording, hasYear })))));

describe("the tapes-wanted rule (HSA-626)", () => {
  it("covers all 24 shows of facts in both lists", () => {
    expect(CASES).toHaveLength(24);
    expect(TAPES_LISTS).toEqual(["setlist", "dated"]);
  });

  for (const list of TAPES_LISTS) {
    for (const facts of CASES) {
      const name = `${list} list: ${facts.choice}, setlist ${facts.hasSetlist ? "yes" : "no"}, recording ${facts.hasRecording ? "yes" : "no"}, year ${facts.hasYear ? "yes" : "no"}`;
      it(name, () => {
        expect(isTapeWanted(list, facts)).toBe(expected(list, facts));
      });
    }
  }

  it("lists an automatic show with a setlist and no recording, and drops it when a recording comes", () => {
    const show: TapeWantFacts = { choice: "AUTOMATIC", hasSetlist: true, hasRecording: false, hasYear: true };
    expect(isTapeWanted("setlist", show)).toBe(true);
    expect(isTapeWanted("setlist", { ...show, hasRecording: true })).toBe(false);
  });

  it("keeps an automatic show with only a date out of the setlist list and in the dated list", () => {
    const show: TapeWantFacts = { choice: "AUTOMATIC", hasSetlist: false, hasRecording: false, hasYear: true };
    expect(isTapeWanted("setlist", show)).toBe(false);
    expect(isTapeWanted("dated", show)).toBe(true);
  });

  it("lets a manual choice win over a recording and over a missing setlist", () => {
    expect(isTapeWanted("setlist", { choice: "ALWAYS", hasSetlist: false, hasRecording: true, hasYear: false })).toBe(true);
    expect(isTapeWanted("dated", { choice: "NEVER", hasSetlist: true, hasRecording: false, hasYear: true })).toBe(false);
  });

  it("puts every show of the setlist list in the dated list", () => {
    for (const facts of CASES) if (isTapeWanted("setlist", facts)) expect(isTapeWanted("dated", facts)).toBe(true);
  });
});

describe("the tapes page's address (HSA-627)", () => {
  it("reads the dated list only from list=dated", () => {
    expect(tapesListOf(new URLSearchParams("list=dated"))).toBe("dated");
    expect(tapesListOf({ list: ["dated", "setlist"] })).toBe("dated");
    expect(tapesListOf(new URLSearchParams(""))).toBe("setlist");
    expect(tapesListOf({ list: "nonsense" })).toBe("setlist");
    expect(tapesListOf({})).toBe("setlist");
  });

  it("gives each list one address, read back as the same list", () => {
    expect(tapesListHref("setlist")).toBe("/tapes-wanted");
    expect(tapesListHref("dated")).toBe("/tapes-wanted?list=dated");
    for (const list of TAPES_LISTS) expect(tapesListOf(new URL(tapesListHref(list), "https://example.org").searchParams)).toBe(list);
  });
});

describe("what Automatic does now, in the show editor (HSA-628)", () => {
  it("says a show with a setlist and no recording is listed", () => {
    expect(automaticWords({ hasSetlist: true, hasRecording: false, hasYear: true })).toBe("Listed: a setlist and no recording.");
    expect(automaticWords({ hasSetlist: true, hasRecording: false, hasYear: false })).toBe("Listed: a setlist and no recording.");
  });

  it("says a show with a recording is not listed, with a setlist or not", () => {
    for (const hasSetlist of BOTH) for (const hasYear of BOTH) expect(automaticWords({ hasSetlist, hasRecording: true, hasYear })).toBe("Not listed: it has a recording.");
  });

  it("says a show with neither a setlist nor a recording is listed only with the dated shows when it has a year, else not listed", () => {
    expect(automaticWords({ hasSetlist: false, hasRecording: false, hasYear: true })).toBe("Listed only with the dated shows: a year, but no setlist and no recording.");
    expect(automaticWords({ hasSetlist: false, hasRecording: false, hasYear: false })).toBe("Not listed: no setlist and no year.");
  });

  it("agrees with the rule for every show of facts", () => {
    for (const facts of CASES.filter((one) => one.choice === "AUTOMATIC")) {
      const words = automaticWords(facts);
      expect(words.startsWith("Listed:")).toBe(isTapeWanted("setlist", facts));
      expect(words.startsWith("Not listed")).toBe(!isTapeWanted("dated", facts));
    }
  });

  it("names each choice in the editor's words", () => {
    expect(CHOICES.map(tapeWantChoiceWords)).toEqual(["Automatic", "Always list it", "Never list it"]);
  });
});
