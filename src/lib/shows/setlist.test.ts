import { describe, expect, it } from "vitest";
import { segment, set, song, talk } from "@/lib/shows/test-objects";
import { buildShowSetlist, lineupText, songNotes } from "./setlist";

describe("buildShowSetlist", () => {
  it("keeps every song in one running line, fragments included, with segues", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Sugaree", { joinsNext: true }), song(2, "Jimmy Carter Rap", { joinsNext: true }), song(1, "Sugaree"), song(3, "Tease", { extent: "FRAGMENT" })]),
    ]);
    const items = setlist.sets[0].items;
    expect(items.map((item) => item.title)).toEqual(["Sugaree", "Jimmy Carter Rap", "Sugaree", "Tease"]);
    expect(items.map((item) => item.joinsNext)).toEqual([true, true, false, false]);
    expect(setlist.footnotes[items[3].footnotes[0] - 1].text).toMatch(/^A fragment or tease/);
  });

  it("marks certainty in the title, never only in a footnote", () => {
    const items = buildShowSetlist([set([song(1, "Maybe", { workCertainty: "PROBABLE" }), song(2, "Unsure", { workCertainty: "POSSIBLE" })])]).sets[0].items;
    expect(items.map((item) => item.title)).toEqual(["Maybe (probable)", "Unsure (possible)"]);
  });

  it("shares one footnote between songs with the same note", () => {
    const setlist = buildShowSetlist([set([song(1, "A", { extent: "PARTIAL" }), song(2, "B", { extent: "PARTIAL" })])]);
    expect(setlist.footnotes).toHaveLength(1);
    expect(setlist.sets[0].items.map((item) => item.footnotes)).toEqual([[1], [1]]);
  });

  it("puts talk in the Stage talk list with its summary, and marks where it fell", () => {
    const setlist = buildShowSetlist([set([song(1, "A"), talk("About the weather"), talk(null), song(2, "Interview", { delivery: "SPOKEN", workCounts: false, summary: "Writing songs" })], { label: "First set" })]);
    expect(setlist.sets[0].items.map((item) => [item.kind, item.title])).toEqual([
      ["song", "A"],
      ["talk", "Talk 1"],
      ["talk", "Talk 2"],
      ["talk", "Talk 3"],
    ]);
    expect(setlist.talk).toEqual([
      expect.objectContaining({ number: 1, summary: "About the weather", words: null, title: null, setLabel: "First set" }),
      expect.objectContaining({ number: 2, summary: null }),
      expect.objectContaining({ number: 3, summary: "Writing songs", title: "Interview" }),
    ]);
  });

  it("gives each talk its public words next to its summary, and nothing for a talk with neither", () => {
    const [a, b, c, d] = [talk("Summary A", { id: 901 }), talk(null, { id: 902 }), talk("Summary C", { id: 903 }), talk(null, { id: 904 })];
    const words = new Map([[901, "Words A"], [902, "Words B"]]);
    const entries = buildShowSetlist([set([a, b, c, d])], words).talk;
    expect(entries.map((entry) => [entry.summary, entry.words])).toEqual([
      ["Summary A", "Words A"],
      [null, "Words B"],
      ["Summary C", null],
      [null, null],
    ]);
  });

  it("shows a container with what it holds, and the tune a song is sung to", () => {
    const setlist = buildShowSetlist([
      set([segment({ workId: null, workTitle: null, children: [song(1, "Sugaree", { joinsNext: true }), song(2, "Independence Day")] }), song(3, "Words", { tuneFrom: { title: "Old Tune", certainty: "PROBABLE" } })]),
    ]);
    const [medley, words] = setlist.sets[0].items;
    expect(medley.title).toBe("Medley");
    expect(medley.children.map((child) => child.title)).toEqual(["Sugaree", "Independence Day"]);
    expect(words.aside).toBe("to the tune of Old Tune (probable)");
  });

  it("never shows a private work's title", () => {
    const item = buildShowSetlist([set([segment({ workId: null, workTitle: null, workIsHidden: true })])]).sets[0].items[0];
    expect(item.title).toBe("Title not public");
    expect(item.href).toBeNull();
  });

  it("links a song to its song page when the work has a slug, and talk never", () => {
    const sets = buildShowSetlist([set([song(1, "Sugaree", { workSlug: "sugaree" }), song(2, "No Page"), talk("Hello.")])]).sets;
    expect(sets[0].items.map((item) => item.href)).toEqual(["/songs/sugaree", null, null]);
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
          { id: 1, name: "Jane Doe", role: "LEAD", scoped: false },
          { id: 2, name: "Scoped Singer", role: "LEAD", scoped: true },
          { id: 3, name: "Harmony Singer", role: "HARMONY", scoped: false },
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
      "With Guest Player (bass), guest.",
      "Without Gone Member (probable).",
    ]);
  });

  it("says a recording played on air does not count, and names an unknown singer plainly", () => {
    expect(songNotes(song(1, "Record", { delivery: "RECORDING_PLAYED", vocals: [{ id: 1, name: null, role: "LEAD", scoped: false }] }))).toEqual([
      "A recording played on air, not a live performance. It is not counted as a song.",
      "Sung by another singer, who is not named.",
    ]);
  });
});

describe("lineupText", () => {
  it("gives the name, the instruments, the role when not a member, and doubt", () => {
    expect(lineupText({ id: 1, name: "Robert Hunter", instruments: ["acoustic guitar", "vocals"], role: "member", certainty: "CONFIRMED" })).toBe(
      "Robert Hunter (acoustic guitar, vocals)",
    );
    expect(lineupText({ id: 2, name: "Larry Guest", instruments: [], role: "guest", certainty: "POSSIBLE" })).toBe("Larry Guest, guest (possible)");
  });
});
