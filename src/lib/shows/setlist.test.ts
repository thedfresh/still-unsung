import { describe, expect, it } from "vitest";
import { set, song, talk } from "@/lib/shows/test-objects";
import { buildShowSetlist, songNotes } from "./setlist";

describe("buildShowSetlist", () => {

  it("marks certainty in the title, never only in a footnote", () => {
    const items = buildShowSetlist([set([song(1, "Maybe", { workCertainty: "PROBABLE" }), song(2, "Unsure", { workCertainty: "POSSIBLE" })])]).sets[0].items;
    expect(items.map((item) => item.title)).toEqual(["Maybe (probable)", "Unsure (possible)"]);
  });

  it("shares one footnote between songs with the same note", () => {
    const setlist = buildShowSetlist([set([song(1, "A", { extent: "PARTIAL" }), song(2, "B", { extent: "PARTIAL" })])]);
    expect(setlist.footnotes).toHaveLength(1);
    expect(setlist.sets[0].items.map((item) => item.footnotes)).toEqual([[1], [1]]);
  });
});

describe("stage talk lines", () => {
  const lines = (sets: Parameters<typeof buildShowSetlist>[0], words?: Map<number, string>) => buildShowSetlist(sets, words).talk.map((entry) => entry.lead);

  it("names each talk by the songs next to it in its set", () => {
    const sets = [set([talk("a"), song(1, "A"), talk("b"), song(2, "B"), talk("c")], { label: "Set 1" })];
    expect(lines(sets)).toEqual(["Before A:", "Between A and B:", "After B:"]);
  });

  it("looks past another talk to the nearest song, and names the set when it holds no song", () => {
    expect(lines([set([song(1, "A"), talk("x"), talk("y"), song(2, "B")])])).toEqual(["Between A and B:", "Between A and B:"]);
    expect(lines([set([talk("only")], { label: "Interview" })])).toEqual(["Interview:"]);
  });

  it("gives the public words, else the summary", () => {
    const spoken = talk("A summary");
    const quiet = talk("Another summary");
    const entries = buildShowSetlist([set([song(1, "A"), spoken, quiet])], new Map([[spoken.id, "Words as heard"]])).talk;
    expect(entries.map((entry) => [entry.text, entry.isWords])).toEqual([["Words as heard", true], ["Another summary", false]]);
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
        playedCertainty: "PROBABLE",
        vocals: [
          { id: 1, name: "Jane Doe", role: "LEAD", songLead: true, partWords: null },
          { id: 2, name: "Scoped Singer", role: "LEAD", songLead: false, partWords: "lead on the bridge" },
          { id: 3, name: "Harmony Singer", role: "HARMONY", songLead: false, partWords: null },
        ],
        lineup: [
          { id: 4, name: "Guest Player", instruments: ["bass"], role: "guest", certainty: "CONFIRMED" },
          { id: 5, name: "Gone Member", instruments: [], role: "absent", certainty: "PROBABLE" },
        ],
      }),
    );
    expect(notes).toEqual([
      "Partial: last verse only.",
      "Probably played: reported, but not on the known recording.",
      "The recording starts after the song began.",
      "The recording has a gap in this song.",
      "Sung by Jane Doe.",
      "lead on the bridge: Scoped Singer.",
      "With Guest Player (bass), guest.",
      "Without Gone Member (probable).",
    ]);
  });

  it("prints the closing full stop of a portion note once (HSA-328)", () => {
    expect(songNotes(song(1, "A", { extent: "PARTIAL", portionNote: "First verse only." }))).toEqual(["Partial: First verse only."]);
    expect(songNotes(song(1, "A", { extent: "FRAGMENT", portionNote: "A few bars." }))).toEqual(["A fragment or tease: A few bars. It is not counted as a song."]);
    expect(songNotes(song(1, "A", { extent: "COMPLETE", portionNote: "Second half." }))).toEqual(["Portion: Second half."]);
  });
});
