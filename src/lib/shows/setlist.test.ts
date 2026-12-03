import { describe, expect, it } from "vitest";
import { set, song } from "@/lib/shows/test-objects";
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
});
