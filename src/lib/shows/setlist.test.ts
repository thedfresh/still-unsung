import { describe, expect, it } from "vitest";
import { hunterOut, set, song, talk, vocal } from "@/lib/shows/test-objects";
import { buildShowSetlist, hasSetlist, songNotes } from "./setlist";

describe("hasSetlist", () => {
  it("is false with no set, or with sets that hold no segment; true when any set holds one", () => {
    expect(hasSetlist([])).toBe(false);
    expect(hasSetlist([set([]), set([])])).toBe(false);
    expect(hasSetlist([set([]), set([song(1, "A")])])).toBe(true);
  });
});

describe("buildShowSetlist", () => {

  it('keeps a doubt beside the title for the "?" mark, never only in a footnote', () => {
    const line = buildShowSetlist([set([song(1, "Maybe", { workCertainty: "PROBABLE" }), song(2, "Unsure", { workCertainty: "POSSIBLE" })])]).sets[0].line;
    expect(line.map((entry) => [entry.titles[0].title, entry.titles[0].doubt])).toEqual([["Maybe", undefined], ["Unsure", "possible"]]);
  });

  it("numbers the song's own public notes with the line's notes; cuts, gaps and singers stay in the Verbose view (HSA-491)", () => {
    const noted = song(1, "A", { cutAtStart: true, hasGaps: true, notes: [{ id: 1, body: "A public note" }], vocals: [vocal("Jane Doe")] });
    const setlist = buildShowSetlist([set([noted, song(2, "B", { extent: "PARTIAL" })])]);
    expect(setlist.notes.map((note) => note.text)).toEqual(["A public note"]);
    expect(setlist.sets[0].line.map((entry) => entry.marks)).toEqual([[1], []]);
    expect(JSON.stringify(setlist)).not.toContain("recording");
  });

  it("puts the tune and a doubt that it was played in the notes, not on the line; a probable play is a style, not a note (HSA-569, HSA-638)", () => {
    const setlist = buildShowSetlist([
      set([
        song(1, "A", { extent: "PARTIAL", playedCertainty: "POSSIBLE" }),
        song(2, "B", { playedCertainty: "UNKNOWN" }),
        song(3, "C", { tuneFrom: { title: "Old Tune", certainty: "CONFIRMED" } }),
      ]),
    ]);
    expect(setlist.sets[0].line.map((entry) => entry.titles[0].title)).toEqual(["A", "B", "C"]);
    expect(setlist.notes.map((note) => note.text)).toEqual([
      "Possibly played: reported, but not on the known recording",
      "Not known if it was played",
      "To the tune of Old Tune",
    ]);
    expect(setlist.sets[0].line.map((entry) => entry.marks)).toEqual([[1], [2], [3]]);
    expect(buildShowSetlist([set([song(1, "P", { playedCertainty: "PROBABLE" })])]).notes).toEqual([]);
  });

  it("names every guest on each song, even when the song before had the same guests (HSA-569)", () => {
    const guest = (id: number, name: string) => ({ id, name, instruments: ["harp"], role: "guest" as const, certainty: "CONFIRMED" as const });
    const setlist = buildShowSetlist([
      set([song(1, "A", { lineup: [guest(1, "Ann Guest")] }), song(2, "B", { lineup: [guest(2, "Bo Guest"), guest(1, "Ann Guest")] }), song(3, "C", { lineup: [guest(1, "Ann Guest"), guest(2, "Bo Guest")] })]),
    ]);
    expect(setlist.notes.map((note) => note.text)).toEqual(["With Ann Guest on harp", "With Ann Guest on harp and Bo Guest on harp"]);
    expect(setlist.sets[0].line.map((entry) => entry.marks)).toEqual([[1], [2], [2]]);
  });

  it("takes a fragment out of the line from the counting mark, and who sang from singersOfItem", () => {
    const line = buildShowSetlist([set([song(1, "A", { extent: "FRAGMENT", counting: "fragment" }), song(2, "B", { vocals: [vocal("Jane Doe")] }), talk("hi")])]).sets[0].line;
    expect(line.map((entry) => [entry.titles[0].title, entry.titles[0].singers.byOther])).toEqual([["B", true]]);
  });
});

describe("stage talk lines", () => {
  const lines = (sets: Parameters<typeof buildShowSetlist>[0], words?: Map<number, string>) => buildShowSetlist(sets, words).talk.map((entry) => entry.lead);

  it("names each talk 'before' the next song in its set, else 'after' the song before it", () => {
    const sets = [set([talk("a"), song(1, "A"), talk("b"), song(2, "B"), talk("c")], { label: "Set 1" })];
    expect(lines(sets)).toEqual(["Before A", "Before B", "After B"]);
  });

  it("looks past another talk to the nearest song, and names the set when it holds no song", () => {
    expect(lines([set([song(1, "A"), talk("x"), talk("y"), song(2, "B")])])).toEqual(["Before B"]);
    expect(lines([set([talk("only")], { label: "Interview" })])).toEqual(["Interview"]);
    expect(lines([set([talk("only")], { label: "" })])).toEqual(["Main set"]);
  });

  it("gives the public words, else the summary", () => {
    const spoken = talk("A summary");
    const quiet = talk("Another summary");
    const entries = buildShowSetlist([set([song(1, "A"), spoken, quiet])], new Map([[spoken.id, "Words as heard"]])).talk;
    expect(entries.flatMap((entry) => entry.lines.map((line) => [line.text, line.isWords]))).toEqual([["Words as heard", true], ["Another summary", false]]);
  });

  it("makes talk that follows talk one conversation, and names its speakers when someone other than Hunter speaks", () => {
    const hunter = { deliveredBy: "Robert Hunter", deliveredByHunter: true };
    const audience = { deliveredBy: "Audience" };
    const spoken = (sets: Parameters<typeof buildShowSetlist>[0]) =>
      buildShowSetlist(sets).talk.map((entry) => entry.lines.map((line) => [line.speaker?.name ?? null, line.text]));
    expect(spoken([set([talk("Call", audience), talk("Reply", hunter), song(1, "A"), talk("Alone", hunter)])])).toEqual([
      [["Audience", "Call"], ["Hunter", "Reply"]],
      [[null, "Alone"]],
    ]);
    expect(spoken([set([talk("One", hunter), talk("Two", hunter)])])).toEqual([[[null, "One"], [null, "Two"]]]);
    // A speaker who is not known has no name, and a doubt stays beside the name.
    const doubted = buildShowSetlist([set([talk("x"), talk("y", { deliveredBy: "Jane Doe", deliveredByCertainty: "POSSIBLE" })])]).talk[0].lines;
    expect(doubted.map((line) => line.speaker)).toEqual([null, { name: "Jane Doe", doubt: "possible" }]);
    // The end of a set ends a conversation.
    expect(spoken([set([talk("x"), talk("y")]), set([talk("z")])])).toHaveLength(2);
  });

  it("keeps an exchange together across a fragment, which is a line in its place", () => {
    const fragment = (over = {}) => song(2, "Tease", { extent: "FRAGMENT", counting: "fragment", workSlug: "tease", ...over });
    const drawn = (segments: Parameters<typeof set>[0], words?: Map<number, string>) =>
      buildShowSetlist([set(segments)], words).talk.map((entry) => entry.lines.map((line) => (line.fragment ? `[${line.fragment.lead} ${line.fragment.title}] ${line.text ?? ""}`.trim() : line.text)));
    const b = song(3, "B");
    expect(drawn([talk("x"), fragment(), talk("y"), b])).toEqual([["x", "[Hunter sings a fragment of Tease]", "y"]]);
    // Only between two talks: at the start or the end of the talk it stays a note of the setlist.
    expect(drawn([fragment(), talk("x"), fragment(), b, talk("y")])).toEqual([["x"], ["y"]]);
    expect(drawn([talk("x"), fragment(), b, fragment(), talk("y")])).toEqual([["x"], ["y"]]);
    // A set of fragments only keeps them on the line, so there they end a conversation.
    expect(drawn([talk("x"), fragment(), talk("y")])).toEqual([["x"], ["y"]]);
    // Who sang: the singer, else who delivered it; no one when Hunter sat out. A title that is not public stays hidden.
    expect(drawn([talk("x"), fragment({ vocals: [vocal("Jane Doe")] }), talk("y"), b])[0][1]).toBe("[Jane Doe sings a fragment of Tease]");
    expect(drawn([talk("x"), fragment({ deliveredBy: "Jane Doe", deliveredByCertainty: "POSSIBLE" }), talk("y"), b])[0][1]).toBe("[Jane Doe (possible) sings a fragment of Tease]");
    expect(drawn([talk("x"), fragment({ hunterSatOut: true }), talk("y"), b])[0][1]).toBe("[A fragment of Tease]");
    expect(drawn([talk("x"), fragment({ workTitle: null, workSlug: null, workIsHidden: true }), talk("y"), b])[0][1]).toBe("[Hunter sings a fragment of a song whose title is not public]");
    expect(drawn([talk("x"), fragment({ deliveredByHidden: true }), talk("y"), b])[0][1]).toBe("[A fragment of Tease]");
    // With no delivery of its own, the work's default counts.
    expect(drawn([talk("x"), fragment({ delivery: null, workDefaultDelivery: "SPOKEN" }), talk("y"), b])[0][1]).toBe("[Hunter recites a fragment of Tease]");
    // Its words show only when they are public.
    const sung = fragment();
    expect(drawn([talk("x"), sung, talk("y"), b], new Map([[sung.id, "La la"]]))[0][1]).toBe("[Hunter sings a fragment of Tease] La la");
  });

  it("names a talk by a song on the line, not by a fragment that became a note", () => {
    const fragment = (id: number, title: string) => song(id, title, { extent: "FRAGMENT", counting: "fragment" });
    expect(lines([set([song(1, "A"), talk("x"), fragment(2, "Tease"), song(3, "B")])])).toEqual(["Before B"]);
    expect(lines([set([song(1, "A"), fragment(2, "Tease"), talk("x")])])).toEqual(["After A"]);
    // A set of fragments only keeps them on the line, so a talk can be named by one.
    expect(lines([set([talk("x"), fragment(2, "Tease")])])).toEqual(["Before Tease"]);
  });

  it("leaves out a talk with no public words, no summary and no interview title", () => {
    const empty = talk(null);
    const built = buildShowSetlist([set([empty]), set([song(1, "A"), talk(null), talk("Said"), talk(null, { workTitle: "An interview", workCounts: false })])]);
    expect(built.talk.map((entry) => [entry.number, entry.lines[0].text, entry.interview !== null])).toEqual([
      [1, "Said", false],
      [2, null, true],
    ]);
    expect(buildShowSetlist([set([talk(null)])]).talk).toEqual([]);
  });
});

describe("stage talk the Complete view shows (item 216)", () => {
  const flagged = (summary: string) => talk(summary);
  const dull = (summary: string) => talk(summary, { onShowPage: false });
  const texts = (built: ReturnType<typeof buildShowSetlist>) => built.talk.map((entry) => entry.lines.map((line) => line.text ?? `[${line.fragment?.title}]`));

  it("keeps only flagged talk, numbered from 1, and says that talk was left out", () => {
    const built = buildShowSetlist([set([dull("x"), song(1, "A"), flagged("y"), song(2, "B")])], undefined, undefined, { talkFlag: true });
    expect(texts(built)).toEqual([["y"]]);
    expect(built.talk[0]).toMatchObject({ number: 1, lead: "Before B" });
    expect(built.talkLeftOut).toBe(true);
  });

  it("shows a whole exchange, with the fragment inside it, when one part of it is flagged", () => {
    const tease = song(3, "Tease", { extent: "FRAGMENT", counting: "fragment" });
    const built = buildShowSetlist([set([song(1, "A"), dull("x"), tease, flagged("y"), dull("z"), song(2, "B")])], undefined, undefined, { talkFlag: true });
    expect(texts(built)).toEqual([["x", "[Tease]", "y", "z"]]);
    expect(built.talkLeftOut).toBe(false);
  });

  it("says that talk was left out when none of it is flagged", () => {
    const built = buildShowSetlist([set([song(1, "A"), dull("x")])], undefined, undefined, { talkFlag: true });
    expect(built.talk).toEqual([]);
    expect(built.talkLeftOut).toBe(true);
  });

  it("keeps all talk where the flag does not apply (an interview), and leaves nothing out", () => {
    const built = buildShowSetlist([set([dull("x"), song(1, "A"), flagged("y")])]);
    expect(texts(built)).toEqual([["x"], ["y"]]);
    expect(built.talkLeftOut).toBe(false);
  });
});

describe("songNotes", () => {
  it("says partial, cuts, gaps, doubt that it was played, who sang and the guests", () => {
    const notes = songNotes(
      song(1, "A", {
        extent: "PARTIAL",
        portionNote: "last verse only",
        cutAtStart: true,
        hasGaps: true,
        playedCertainty: "POSSIBLE",
        vocals: [
          vocal("Jane Doe"),
          vocal("Scoped Singer", { songLead: false, partWords: "lead on the bridge" }),
          vocal("Harmony Singer", { role: "HARMONY", songLead: false }),
        ],
        lineup: [
          { id: 4, name: "Guest Player", instruments: ["bass"], role: "guest", certainty: "CONFIRMED" },
          { id: 5, name: "Gone Member", instruments: [], role: "absent", certainty: "PROBABLE" },
        ],
      }),
    );
    expect(notes).toEqual([
      "Partial: last verse only.",
      "Possibly played: reported, but not on the known recording.",
      "The recording starts after the song began.",
      "The recording has a gap in this song.",
      "Sung by Jane Doe.",
      "lead on the bridge: Scoped Singer.",
      "With Guest Player on bass.",
      "Without Gone Member.",
    ]);
  });

  it("says that a song is reported from someone's memory (item 202)", () => {
    expect(songNotes(song(1, "A", { playedCertainty: "PROBABLE" }))).toEqual(["Reported from someone's memory."]);
  });

  it("prints the closing full stop of a portion note once (HSA-328)", () => {
    expect(songNotes(song(1, "A", { extent: "PARTIAL", portionNote: "First verse only." }))).toEqual(["Partial: First verse only."]);
    expect(songNotes(song(1, "A", { extent: "FRAGMENT", portionNote: "A few bars." }))).toEqual(["A fragment or tease: A few bars. It is not counted as a song."]);
    expect(songNotes(song(1, "A", { extent: "COMPLETE", portionNote: "Second half." }))).toEqual(["Portion: Second half."]);
  });
});

describe("a song or a set Hunter sat out (HSA-400, item 153)", () => {
  it("keeps the song in its place, greyed, with the footnote in place of 'Without Robert Hunter'", () => {
    const out = song(2, "Sat Out", { lineup: [hunterOut()], hunterSatOut: true });
    const built = buildShowSetlist([set([song(1, "Kept"), out, song(3, "After")])]).sets[0];
    expect(built.line.map((entry) => [entry.titles[0].title, entry.satOut])).toEqual([["Kept", false], ["Sat Out", true], ["After", false]]);
    expect(built.satOut).toBe(false);
    expect(songNotes(out)).toEqual(["Hunter did not perform on this song."]);
  });

  it("says 'probably' when his absence from the song is only probable, but not in a set he sat out", () => {
    const doubted = song(2, "Doubted", { lineup: [hunterOut("PROBABLE")], hunterSatOut: true });
    expect(songNotes(doubted)).toEqual(["Hunter probably did not perform on this song."]);
    const sure = song(3, "Sure", { lineup: [hunterOut()], hunterSatOut: true });
    const absence = (over: Parameters<typeof set>[1]) => buildShowSetlist([set([doubted, sure], over)]).sets[0].line.map((entry) => [entry.satOut, entry.probably]);
    expect(absence({})).toEqual([[true, true], [true, undefined]]);
    expect(absence({ hunterSatOut: true })).toEqual([[true, undefined], [true, undefined]]);
  });

  it("follows the counting module's flag, not the public lineup lines (a private absent entry)", () => {
    const privateOnly = song(2, "Private Absent", { hunterSatOut: true });
    const publicLineOnly = song(3, "Public Line Only", { lineup: [hunterOut()] });
    const line = buildShowSetlist([set([privateOnly, publicLineOnly])]).sets[0].line;
    expect(line.map((entry) => entry.satOut)).toEqual([true, false]);
    expect(songNotes(privateOnly)).toEqual(["Hunter did not perform on this song."]);
  });

  it("greys every row of a set Hunter sat out; another absent member keeps the old note and no grey", () => {
    const built = buildShowSetlist([set([song(1, "One"), talk("Hello"), song(2, "Two")], { lineup: [hunterOut()], hunterSatOut: true })]).sets[0];
    expect(built.satOut).toBe(true);
    expect(built.line.every((entry) => entry.satOut)).toBe(true);
    const other = song(3, "Other", { lineup: [{ id: 9, name: "Gone Member", instruments: [], role: "absent", certainty: "CONFIRMED" }] });
    expect(buildShowSetlist([set([other])]).sets[0].line[0].satOut).toBe(false);
    expect(songNotes(other)).toEqual(["Without Gone Member."]);
  });

  it("says whether the set's own lineup line holds the absence; a private entry does not", () => {
    const publicSet = buildShowSetlist([set([song(1, "One")], { lineup: [hunterOut()], hunterSatOut: true })]).sets[0];
    const privateSet = buildShowSetlist([set([song(1, "One")], { hunterSatOut: true })]).sets[0];
    expect([publicSet.satOut, publicSet.absenceSaid]).toEqual([true, true]);
    expect([privateSet.satOut, privateSet.absenceSaid]).toEqual([true, false]);
  });
});
