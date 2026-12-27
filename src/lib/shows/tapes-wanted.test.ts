import { describe, expect, it } from "vitest";
import { automaticWords, isTapeWanted, tapeSectionOf, tapeWantChoiceWords, TAPES_LISTS, tapesListHref, tapesListOf, type TapesSection, type TapeWantChoice, type TapeWantFacts } from "./tapes-wanted";

// HSA-626, HSA-646: every choice × marked yes/no × songs yes/no × all from memory yes/no ×
// recording yes/no × year yes/no, for both lists.
// Invented shows only.

const CHOICES: readonly TapeWantChoice[] = ["AUTOMATIC", "ALWAYS", "NEVER"];
const BOTH = [true, false] as const;

/** The expected section, written out as the plan log (2026-12-20, 2026-12-27) states it, not computed by the rule. */
function expected(list: string, facts: TapeWantFacts): TapesSection | null {
  if (facts.choice === "NEVER") return null;
  if (facts.tapeKnown) return facts.hasRecording && facts.choice !== "ALWAYS" ? null : "known";
  if (facts.choice === "ALWAYS") return "list";
  if (list === "setlist") return facts.hasSongs && !facts.allFromMemory && !facts.hasRecording ? "list" : null;
  return (facts.hasSongs || facts.hasYear) && !facts.hasRecording ? "list" : null;
}

const CASES = CHOICES.flatMap((choice) => BOTH.flatMap((tapeKnown) => BOTH.flatMap((hasSongs) => (hasSongs ? BOTH : [false]).flatMap((allFromMemory) => BOTH.flatMap((hasRecording) => BOTH.map((hasYear): TapeWantFacts => ({ choice, tapeKnown, hasSongs, allFromMemory, hasRecording, hasYear })))))));
const UNMARKED = CASES.filter((facts) => !facts.tapeKnown);
const MARKED = CASES.filter((facts) => facts.tapeKnown);

describe("the tapes-wanted rule (HSA-626)", () => {
  it("covers all 72 shows of facts in both lists", () => {
    expect(CASES).toHaveLength(72);
    expect(TAPES_LISTS).toEqual(["setlist", "dated"]);
  });

  for (const list of TAPES_LISTS) {
    for (const facts of CASES) {
      const name = `${list} list: ${facts.choice}, ${facts.tapeKnown ? "marked" : "not marked"}, songs ${facts.hasSongs ? (facts.allFromMemory ? "from memory" : "yes") : "no"}, recording ${facts.hasRecording ? "yes" : "no"}, year ${facts.hasYear ? "yes" : "no"}`;
      it(name, () => {
        expect(tapeSectionOf(list, facts)).toBe(expected(list, facts));
        expect(isTapeWanted(list, facts)).toBe(expected(list, facts) !== null);
      });
    }
  }
});

describe("the section \"Tapes we know exist\" (HSA-646), one test per row of the ticket's table", () => {
  it("\"Never list it\": not on the page, marked or not", () => {
    for (const facts of CASES.filter((one) => one.choice === "NEVER")) for (const list of TAPES_LISTS) expect(tapeSectionOf(list, facts)).toBeNull();
  });

  it("marked, no public recording: in the top section, with or without a setlist, in both lists", () => {
    for (const facts of MARKED.filter((one) => one.choice !== "NEVER" && !one.hasRecording)) for (const list of TAPES_LISTS) expect(tapeSectionOf(list, facts)).toBe("known");
    // No setlist and no year: still listed.
    expect(tapeSectionOf("setlist", { choice: "AUTOMATIC", tapeKnown: true, hasSongs: false, allFromMemory: false, hasRecording: false, hasYear: false })).toBe("known");
  });

  it("marked, with a public recording: not on the page, unless \"Always list it\"; then in the top section", () => {
    for (const facts of MARKED.filter((one) => one.hasRecording)) {
      for (const list of TAPES_LISTS) expect(tapeSectionOf(list, facts)).toBe(facts.choice === "ALWAYS" ? "known" : null);
    }
  });

  it("not marked: as before, never in the top section", () => {
    for (const facts of UNMARKED) for (const list of TAPES_LISTS) expect(tapeSectionOf(list, facts)).not.toBe("known");
  });

  it("puts a show in one section at most, and the same section in both lists when marked", () => {
    for (const facts of MARKED) expect(tapeSectionOf("setlist", facts)).toBe(tapeSectionOf("dated", facts));
  });
});

describe("the two lists (HSA-626)", () => {
  it("lists an automatic show with a setlist and no recording, and drops it when a recording comes", () => {
    const show: TapeWantFacts = { choice: "AUTOMATIC", tapeKnown: false, hasSongs: true, allFromMemory: false, hasRecording: false, hasYear: true };
    expect(isTapeWanted("setlist", show)).toBe(true);
    expect(isTapeWanted("setlist", { ...show, hasRecording: true })).toBe(false);
  });

  it("keeps an automatic show with only a date out of the setlist list and in the dated list", () => {
    const show: TapeWantFacts = { choice: "AUTOMATIC", tapeKnown: false, hasSongs: false, allFromMemory: false, hasRecording: false, hasYear: true };
    expect(isTapeWanted("setlist", show)).toBe(false);
    expect(isTapeWanted("dated", show)).toBe(true);
  });

  it("keeps a show whose whole setlist is from memory out of the setlist list and in the dated list, with a year or not", () => {
    for (const hasYear of BOTH) {
      const show: TapeWantFacts = { choice: "AUTOMATIC", tapeKnown: false, hasSongs: true, allFromMemory: true, hasRecording: false, hasYear };
      expect([isTapeWanted("setlist", show), isTapeWanted("dated", show)]).toEqual([false, true]);
      expect(isTapeWanted("setlist", { ...show, choice: "ALWAYS" })).toBe(true);
      expect(automaticWords(show)).toBe("Listed only with all the shows without a recording: every song is known only from someone's memory.");
    }
  });

  it("lets a manual choice win over a recording and over a missing setlist", () => {
    expect(isTapeWanted("setlist", { choice: "ALWAYS", tapeKnown: false, hasSongs: false, allFromMemory: false, hasRecording: true, hasYear: false })).toBe(true);
    expect(isTapeWanted("dated", { choice: "NEVER", tapeKnown: false, hasSongs: true, allFromMemory: false, hasRecording: false, hasYear: true })).toBe(false);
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
    expect(automaticWords({ hasSongs: true, allFromMemory: false, hasRecording: false, hasYear: true })).toBe("Listed: a setlist and no recording.");
    expect(automaticWords({ hasSongs: true, allFromMemory: false, hasRecording: false, hasYear: false })).toBe("Listed: a setlist and no recording.");
  });

  it("says a show with a recording is not listed, with a setlist or not", () => {
    for (const hasSongs of BOTH) for (const hasYear of BOTH) expect(automaticWords({ hasSongs, allFromMemory: false, hasRecording: true, hasYear })).toBe("Not listed: it has a recording.");
  });

  it("says a show with neither a setlist nor a recording is listed only with the dated shows when it has a year, else not listed", () => {
    expect(automaticWords({ hasSongs: false, allFromMemory: false, hasRecording: false, hasYear: true })).toBe("Listed only with the dated shows: a year, but no known songs and no recording.");
    expect(automaticWords({ hasSongs: false, allFromMemory: false, hasRecording: false, hasYear: false })).toBe("Not listed: no known songs and no year.");
  });

  it("agrees with the rule for every show of facts", () => {
    for (const facts of CASES.filter((one) => one.choice === "AUTOMATIC")) {
      const words = automaticWords(facts, facts.tapeKnown);
      expect(words.startsWith("Listed:") || words.startsWith("Listed under")).toBe(isTapeWanted("setlist", facts));
      expect(words.startsWith("Not listed")).toBe(!isTapeWanted("dated", facts));
    }
  });

  it("says a marked show is listed under \"Tapes we know exist\" until it has a recording (HSA-646)", () => {
    for (const hasSongs of BOTH) {
      expect(automaticWords({ hasSongs, allFromMemory: false, hasRecording: false, hasYear: false }, true)).toBe('Listed under "Tapes we know exist": a tape is known and no recording.');
      expect(automaticWords({ hasSongs, allFromMemory: false, hasRecording: true, hasYear: true }, true)).toBe("Not listed: it has a recording.");
    }
  });

  it("names each choice in the editor's words", () => {
    expect(CHOICES.map(tapeWantChoiceWords)).toEqual(["Automatic", "Always list it", "Never list it"]);
  });
});
