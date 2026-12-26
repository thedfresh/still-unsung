import { describe, expect, it } from "vitest";
import { doubtRank, guestLine, guestLineParts, leadVocalsNote, performerRole, attributedWords, quotedWords, talkFragmentLead, recordingTypeName, releaseLinkLead, releaseLinkName, releasedNote, allReleasedNote, usualLeadsFact } from "./show-page";

describe("the lead singers' words (item 157)", () => {
  it("names one singer as before and lists two or more as lead vocals, on the show page and the song page", () => {
    expect(leadVocalsNote(["Robert Hunter"])).toBe("Sung by Robert Hunter.");
    expect(leadVocalsNote([null])).toBe("Sung by another singer, who is not named.");
    expect(leadVocalsNote(["Robert Hunter", "Barry Melton"])).toBe("Lead vocals: Robert Hunter, Barry Melton.");
    expect(usualLeadsFact(["Robert Hunter"])).toEqual(["Usual singer", "Robert Hunter"]);
    expect(usualLeadsFact(["Robert Hunter", null])).toEqual(["Usual lead vocals", "Robert Hunter, not known"]);
  });
});

describe("the Complete view's card words", () => {
  it("names a recording type in full for a screen reader, and words an unknown type plainly", () => {
    expect(recordingTypeName("AUD")).toBe("audience recording");
    expect(recordingTypeName("SBD")).toBe("soundboard recording");
    expect(recordingTypeName("Matrix")).toBe("matrix recording");
    expect(recordingTypeName("DAT")).toBe("DAT recording");
  });

  it("gives a person's part in one wording: the doubt after a comma", () => {
    expect(performerRole("member", "CONFIRMED")).toBe("member");
    expect(performerRole("guest", "POSSIBLE")).toBe("guest, possible");
    expect(performerRole("guest", "CONFIRMED")).toBe("guest");
    expect(performerRole("member", "PROBABLE")).toBe("member");
    expect(performerRole("member", "UNKNOWN")).toBe("member, not known");
    expect(performerRole("absent", "CONFIRMED")).toBe("absent");
  });

  it("writes a guest's whole line in one wording: instruments, doubt first, then where", () => {
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED")).toBe("with Jane Doe on guitar");
    expect(guestLine("Jane Doe", ["guitar", "bass"], "CONFIRMED")).toBe("with Jane Doe on guitar and bass");
    expect(guestLine("Jane Doe", ["guitar", "bass", "harp"], "CONFIRMED")).toBe("with Jane Doe on guitar, bass and harp");
    expect(guestLine("Jane Doe", [], "CONFIRMED")).toBe("with Jane Doe");
    expect(guestLine("Jane Doe", ["guitar"], "POSSIBLE")).toBe("possibly with Jane Doe on guitar");
    expect(guestLine("Jane Doe", [], "PROBABLE")).toBe("with Jane Doe");
    expect(guestLine("Jane Doe", [], "CONFIRMED", [{ kind: "set", label: "Set 1", certainty: "PROBABLE" }, { kind: "set", label: "Set 2", certainty: "POSSIBLE" }])).toBe(
      "with Jane Doe, in Set 1, and possibly in Set 2",
    );
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [{ kind: "set", label: "Set 2" }])).toBe("with Jane Doe on guitar, in Set 2");
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [{ kind: "song", label: "Song A" }])).toBe("with Jane Doe on guitar, on Song A");
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [{ kind: "song", label: "Song A" }, { kind: "song", label: "Song B" }, { kind: "song", label: "Song C" }])).toBe("with Jane Doe on guitar, on Song A, Song B and Song C");
    expect(guestLine("Jane Doe", [], "CONFIRMED", [{ kind: "set", label: "Set 1" }, { kind: "set", label: "Set 2" }, { kind: "song", label: "Song A" }])).toBe("with Jane Doe, in Set 1 and Set 2, on Song A");
    expect(guestLine("Jane Doe", [], "POSSIBLE", [{ kind: "talk", label: "" }])).toBe("possibly with Jane Doe, in stage talk");
  });

  it("keeps the places in the order given and names the doubt of each place", () => {
    const place = (label: string, certainty: string, kind: "set" | "song" = "song") => ({ kind, label, certainty });
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [place("Song A", "CONFIRMED"), place("Song B", "CONFIRMED"), place("Song C", "POSSIBLE")])).toBe("with Jane Doe on guitar, on Song A and Song B, and possibly on Song C");
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [place("Song A", "PROBABLE"), place("Song B", "CONFIRMED")])).toBe("with Jane Doe on guitar, on Song A and Song B");
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [place("Song A", "POSSIBLE"), place("Song B", "CONFIRMED")])).toBe("with Jane Doe on guitar, possibly on Song A, and on Song B");
    expect(guestLine("Jane Doe", [], "CONFIRMED", [place("Song A", "CONFIRMED"), place("Set 2", "CONFIRMED", "set"), place("Song D", "CONFIRMED")])).toBe("with Jane Doe, on Song A, in Set 2, on Song D");
    expect(guestLine("Jane Doe", ["guitar"], "CONFIRMED", [place("Song A", "POSSIBLE"), place("Song B", "POSSIBLE")])).toBe("possibly with Jane Doe on guitar, on Song A and Song B");
    expect(guestLine("Jane Doe", [], "CONFIRMED", [place("Set 1", "POSSIBLE", "set"), place("Song A", "CONFIRMED")])).toBe("with Jane Doe, possibly in Set 1, and on Song A");
    expect(guestLine("Jane Doe", [], "CONFIRMED", [place("Song A", "CONFIRMED"), place("Song B", "POSSIBLE"), place("Song C", "CONFIRMED"), place("Set 2", "PROBABLE", "set")])).toBe("with Jane Doe, on Song A, possibly on Song B, and on Song C, in Set 2");
    const talk = (certainty: string) => ({ kind: "talk" as const, label: "", certainty });
    expect(guestLine("Jane Doe", [], "CONFIRMED", [talk("CONFIRMED"), place("Song B", "CONFIRMED"), talk("CONFIRMED")])).toBe("with Jane Doe, in stage talk, on Song B");
    expect(doubtRank("UNKNOWN")).toBeGreaterThan(doubtRank("POSSIBLE"));
    expect(guestLine("Jane Doe", [], "CONFIRMED", [place("Song A", "PROBABLE"), place("Song B", "POSSIBLE")])).toBe("with Jane Doe, on Song A, and possibly on Song B");
    expect(doubtRank("PROBABLE")).toBe(doubtRank("CONFIRMED"));
  });

  it("gives the parts around a name that may be a link", () => {
    expect(guestLineParts(["guitar"], "POSSIBLE", [{ kind: "set", label: "Set 2" }])).toEqual({ lead: "possibly with ", tail: " on guitar, in Set 2" });
  });

  it("puts words as heard in curly quotes once", () => {
    expect(quotedWords("Hello there")).toBe("“Hello there”");
    expect(quotedWords(" “Hello there” ")).toBe("“Hello there”");
    expect(quotedWords('"Hello there"')).toBe("“Hello there”");
  });

  it("puts a direction at the start of the words before the quote, but not a doubtful word, a lost word or a link", () => {
    expect(quotedWords("[laughing] Hello there")).toBe("*[laughing]* “Hello there”");
    expect(quotedWords('"[beginning clipped] "...there"')).toBe("*[beginning clipped]* “...there”");
    expect(quotedWords("[laughs]")).toBe("*[laughs]*");
    for (const words of ["[?] there", "[Jane?] Hello", "[unintelligible] there", "[Hello](/x) there", "[[Hello]] there", "Hello [laughs] there"]) {
      expect(quotedWords(words)).toBe(`“${words}”`);
    }
  });

  it("gives words after a speaker's name with no quote marks", () => {
    expect(attributedWords('"Hello there"')).toBe("Hello there");
    expect(attributedWords("[laughing] Hello there")).toBe("*[laughing]* Hello there");
    for (const words of ['This is called "Test Song"', '"Test Song" is next', '"Song A" or "Song B"']) expect(attributedWords(words)).toBe(words);
  });

  it("says who sings a fragment inside an exchange", () => {
    expect(talkFragmentLead(["Hunter"], null)).toBe("Hunter sings a fragment of");
    expect(talkFragmentLead(["Jane Doe", "Hunter"], "SUNG")).toBe("Jane Doe and Hunter sing a fragment of");
    expect(talkFragmentLead(["Hunter"], "SPOKEN")).toBe("Hunter recites a fragment of");
    expect(talkFragmentLead(["Hunter"], "PLAYED")).toBe("An instrumental fragment of");
    expect(talkFragmentLead([], null)).toBe("A fragment of");
  });

  it("says which releases a song is on, and names a release's link to a listening service (item 213)", () => {
    expect(releasedNote(["Invented Box"])).toBe("Released on Invented Box");
    expect(releasedNote(["Invented Album", "Invented Box"])).toBe("Released on Invented Album and Invented Box");
    expect(allReleasedNote(["Invented Box"])).toBe("All songs released on Invented Box");
    expect(releaseLinkName("Invented Box", "Spotify")).toBe("Invented Box on Spotify");
    expect(`${releaseLinkLead("Invented Box")}Tidal`).toBe(releaseLinkName("Invented Box", "Tidal"));
  });
});
