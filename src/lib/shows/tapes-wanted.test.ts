import { describe, expect, it } from "vitest";
import { automaticWords, DEFAULT_TAPES_VIEW, tapeSectionOf, tapeViewsOf, tapeWantChoiceWords, TAPES_VIEWS, tapesViewHref, tapesViewOf, type TapesSection, type TapesView, type TapeWantChoice, type TapeWantFacts } from "./tapes-wanted";

// HSA-666 (with HSA-626 and HSA-646): every choice × marked yes/no × songs yes/no × recording
// yes/no, for the three views. Invented shows only.

const CHOICES: readonly TapeWantChoice[] = ["AUTOMATIC", "ALWAYS", "NEVER"];
const BOTH = [true, false] as const;

/** The expected views, written out as the plan log (2026-12-27, 2026-12-29) states them, not computed by the rule. */
function expected(facts: TapeWantFacts): Partial<Record<TapesView, TapesSection>> {
  const views: Partial<Record<TapesView, TapesSection>> = {};
  // (1) The shows with a public recording, whatever the choice.
  if (facts.hasRecording) views.recordings = "list";
  // "Never list it" keeps a show off the second and third views; "Always list it" keeps one with a recording there.
  if (facts.choice === "NEVER" || (facts.hasRecording && facts.choice !== "ALWAYS")) return views;
  // (2) "Tapes we know exist" first, with or without a setlist; then the shows with a setlist, from memory too.
  if (facts.tapeKnown) views.setlist = "known";
  else if (facts.hasSongs) views.setlist = "list";
  // (3) The shows with neither.
  else views.none = "list";
  return views;
}

const CASES = CHOICES.flatMap((choice) => BOTH.flatMap((tapeKnown) => BOTH.flatMap((hasSongs) => BOTH.map((hasRecording): TapeWantFacts => ({ choice, tapeKnown, hasSongs, hasRecording })))));
const label = (facts: TapeWantFacts) => `${facts.choice}, ${facts.tapeKnown ? "marked" : "not marked"}, songs ${facts.hasSongs ? "yes" : "no"}, recording ${facts.hasRecording ? "yes" : "no"}`;

describe("the three views of the tapes page (HSA-666)", () => {
  it("covers all 24 shows of facts, and the views in the order of the tabs", () => {
    expect(CASES).toHaveLength(24);
    expect(TAPES_VIEWS).toEqual(["recordings", "setlist", "none"]);
    expect(DEFAULT_TAPES_VIEW).toBe("recordings");
  });

  for (const facts of CASES) {
    it(label(facts), () => {
      for (const view of TAPES_VIEWS) expect(tapeSectionOf(view, facts), view).toBe(expected(facts)[view] ?? null);
    });
  }

  it("puts every show in exactly one view, except a show with a recording set to ALWAYS, and one with no recording set to NEVER", () => {
    for (const facts of CASES) {
      const count = tapeViewsOf(facts).length;
      if (facts.choice === "ALWAYS" && facts.hasRecording) expect(count, label(facts)).toBe(2);
      else if (facts.choice === "NEVER" && !facts.hasRecording) expect(count, label(facts)).toBe(0);
      else expect(count, label(facts)).toBe(1);
    }
  });

  it("puts a marked show only in the setlist view's top section, and an unmarked one never there", () => {
    for (const facts of CASES) {
      const known = tapeViewsOf(facts).filter((one) => one.section === "known");
      if (!facts.tapeKnown) expect(known).toEqual([]);
      for (const one of known) expect(one.view).toBe("setlist");
    }
  });

  it("drops a show from the wanted views when a public recording comes, by the rule alone", () => {
    const show: TapeWantFacts = { choice: "AUTOMATIC", tapeKnown: false, hasSongs: true, hasRecording: false };
    expect(tapeViewsOf(show)).toEqual([{ view: "setlist", section: "list" }]);
    expect(tapeViewsOf({ ...show, hasRecording: true })).toEqual([{ view: "recordings", section: "list" }]);
  });
});

describe("the tapes page's address (HSA-666)", () => {
  it("reads the view from ?view=, and anything else is the Recordings view", () => {
    expect(tapesViewOf(new URLSearchParams("view=setlist"))).toBe("setlist");
    expect(tapesViewOf({ view: ["none", "setlist"] })).toBe("none");
    expect(tapesViewOf(new URLSearchParams(""))).toBe("recordings");
    expect(tapesViewOf({ view: "nonsense" })).toBe("recordings");
    expect(tapesViewOf({})).toBe("recordings");
  });

  it("opens a useful view at the old addresses: ?list=dated is the shows only that list held, ?list=setlist the setlist view", () => {
    expect(tapesViewOf(new URLSearchParams("list=dated"))).toBe("none");
    expect(tapesViewOf(new URLSearchParams("list=setlist"))).toBe("setlist");
    // A view in the address wins.
    expect(tapesViewOf(new URLSearchParams("list=dated&view=setlist"))).toBe("setlist");
  });

  it("gives each view one address, read back as the same view", () => {
    expect(TAPES_VIEWS.map(tapesViewHref)).toEqual(["/tapes", "/tapes?view=setlist", "/tapes?view=none"]);
    for (const view of TAPES_VIEWS) expect(tapesViewOf(new URL(tapesViewHref(view), "https://example.org").searchParams)).toBe(view);
  });
});

describe("what Automatic does now, in the show editor (HSA-628)", () => {
  it("names the view that holds the show, and why", () => {
    expect(automaticWords({ hasSongs: true, hasRecording: false })).toBe('Listed under "Setlist, no recording": a setlist and no recording.');
    expect(automaticWords({ hasSongs: false, hasRecording: false })).toBe('Listed under "No setlist or recording": no known songs and no recording.');
    for (const hasSongs of BOTH) expect(automaticWords({ hasSongs, hasRecording: true })).toBe('Listed under "Recordings" only: it has a recording.');
  });

  it("says a marked show is listed under \"Tapes we know exist\" until it has a recording (HSA-646)", () => {
    for (const hasSongs of BOTH) {
      expect(automaticWords({ hasSongs, hasRecording: false }, true)).toBe('Listed under "Tapes we know exist": a tape is known and no recording.');
      expect(automaticWords({ hasSongs, hasRecording: true }, true)).toBe('Listed under "Recordings" only: it has a recording.');
    }
  });

  it("names each choice in the editor's words", () => {
    expect(CHOICES.map(tapeWantChoiceWords)).toEqual(["Automatic", "Always list it", "Never list it"]);
  });
});
