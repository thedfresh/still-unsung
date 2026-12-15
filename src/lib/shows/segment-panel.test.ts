import { describe, expect, it } from "vitest";
import { draftOfData } from "./draft";
import { patchValues } from "./draft-details";
import type { EditSegment, ShowEditData } from "./edit-types";
import { LAST_ROW, lastRowHref, openingPanelRow, openSongPerformance, panelRowKeys, panelSteps, panelWhereWords, segueTarget, songPerformanceWords, stepWorkOf, sungByWords } from "./segment-panel";
import { chipsOf, rowTags } from "./setlist-row";
import { editSegmentDetails, editShowExtras } from "./test-objects";

// HSA-503: the segment panel's steps and summaries, and the row's tags with their panel group.
// Invented data only.

const segment = (id: number, workId: number | null, over: Partial<EditSegment> = {}): EditSegment => ({
  id, rev: 1, sortKey: String.fromCharCode(96 + (id % 26)), number: String(id), workId, workTitle: workId === null ? null : `Song ${workId}`, delivery: null, extent: "COMPLETE", joinsNext: false, portionNote: null, summary: null,
  workDefaultDelivery: null, cutAtStart: false, cutAtEnd: false, hasGaps: false, details: editSegmentDetails(), lineup: [], vocals: [], portion: [], variantTicks: [], renditions: [], attached: [], pageText: "", publicMark: true,
  ...over,
});
const set = (id: number, position: number, segments: EditSegment[]) => ({ id, rev: 1, position, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments });
const show = (sets: ReturnType<typeof set>[]): ShowEditData => ({
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: null, status: "TOOK_PLACE",
  bill: [], lineup: [], lineupBands: [], instruments: [], setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: 1, publicHref: null, legacy: null,
  ...editShowExtras(),
  sets,
});

// Two sets: song 4 comes back in set 2 (a reprise).
const doc = draftOfData(show([set(10, 1, [segment(31, 4), segment(32, 5), segment(33, null, { delivery: "SPOKEN" })]), set(11, 2, [segment(34, 6), segment(35, 4)])]));

describe("the segment panel's ‹ › (HSA-503)", () => {
  it("steps through every row of the show, across sets, from the setlist", () => {
    expect(panelRowKeys(doc, null)).toEqual(["seg-31", "seg-32", "seg-33", "seg-34", "seg-35"]);
    expect(panelSteps(doc, "seg-33", null)).toEqual({ previous: "seg-32", next: "seg-34", position: 3, count: 5 });
    expect(panelSteps(doc, "seg-31", null)).toMatchObject({ previous: null, position: 1 });
  });

  it("steps through only the work's rows when the show was opened from a song's performances", () => {
    expect(panelRowKeys(doc, 4)).toEqual(["seg-31", "seg-35"]);
    expect(panelSteps(doc, "seg-31", 4)).toEqual({ previous: null, next: "seg-35", position: 1, count: 2 });
    expect(panelSteps(doc, "seg-35", 4)).toEqual({ previous: "seg-31", next: null, position: 2, count: 2 });
    // A row of another work is not in the list.
    expect(panelSteps(doc, "seg-32", 4)).toMatchObject({ previous: null, next: null, position: 0 });
  });

  it("opens at the work's first row, at its last after Previous, and at no row from the setlist", () => {
    expect(openingPanelRow(doc, 4)).toBe("seg-31");
    expect(openingPanelRow(doc, 4, LAST_ROW)).toBe("seg-35");
    expect(openingPanelRow(doc, 6)).toBe("seg-34");
    expect(openingPanelRow(doc, null)).toBeNull();
    expect(openingPanelRow(doc, null, LAST_ROW)).toBeNull();
    expect(openingPanelRow(doc, 99)).toBeNull();
  });

  it("steps a row of another work through the setlist, not the song's list", () => {
    expect(stepWorkOf(doc, "seg-35", 4)).toBe(4);
    expect(stepWorkOf(doc, "seg-32", 4)).toBeNull();
    expect(stepWorkOf(doc, "seg-32", null)).toBeNull();
  });

  it("sends Previous to the earlier show's last row of the work, with the index's params kept", () => {
    expect(lastRowHref("/admin/shows/3?work=4&page=2")).toBe("/admin/shows/3?work=4&page=2&row=last");
    expect(lastRowHref("/admin/shows/3")).toBe("/admin/shows/3?row=last");
  });
});

describe("the segment panel's header and chips (HSA-534)", () => {
  it("says where the row is, in the setlist or in the song's performances", () => {
    expect(panelWhereWords(panelSteps(doc, "seg-34", null), 2, false)).toBe("Segment 4 of 5 · Set 2");
    expect(panelWhereWords(panelSteps(doc, "seg-35", 4), 2, true)).toBe("Performance 2 of 2 in this show · Set 2");
  });

  it("names the row a segue runs into, across a set's end, and none when the row stops", () => {
    expect(segueTarget(doc, doc.sets[0].segments[2])).toBeNull();
    const joined = patchValues(doc, "set-10", "seg-33", { joinsNext: true });
    expect(segueTarget(joined, joined.sets[0].segments[2])?.key).toBe("seg-34");
  });

  it("says who sang: the lead singers, else the speaker of spoken words, else the lineup", () => {
    expect(sungByWords(doc.sets[0].segments[0], "Robert Hunter")).toBe("Sung by the lineup");
    expect(sungByWords(doc.sets[0].segments[2], "Robert Hunter")).toBe("Spoken by Robert Hunter");
    const spoken = patchValues(doc, "set-10", "seg-33", { deliveredBy: { id: 7, label: "Pat Speaker" } });
    expect(sungByWords(spoken.sets[0].segments[2], "Robert Hunter")).toBe("Spoken by Pat Speaker");
    const lead = (personLabel: string) => ({ key: personLabel, id: null, rev: 0, personId: 1, personLabel, role: "LEAD", removed: false }) as unknown as NonNullable<(typeof doc.sets)[0]["segments"][0]["vocals"]>[0];
    const sung = { ...doc.sets[0].segments[0], vocals: [lead("Ann Singer"), lead("Bo Singer"), lead("Cy Singer")] };
    expect(sungByWords(sung, "Robert Hunter")).toBe("Sung by Ann Singer, Bo Singer and Cy Singer");
  });
});

describe("a row's tags (HSA-503)", () => {
  it("names the panel group of each fact, amber for a doubt and grey for a row readers cannot see", () => {
    const changed = patchValues(doc, "set-10", "seg-31", { extent: "FRAGMENT", hasGaps: true, playedCertainty: "POSSIBLE", deliveredBy: { id: 7, label: "Pat Speaker" }, publicMark: false });
    expect(rowTags(changed.sets[0].segments[0], new Set(), 99)).toEqual([
      { label: "fragment", group: "how", tone: "plain" },
      { label: "gaps", group: "how", tone: "plain" },
      { label: "played (possible)", group: "how", tone: "doubt" },
      { label: "by Pat Speaker", group: "who", tone: "plain" },
      { label: "not public", group: "notes", tone: "notpublic" },
    ]);
    // The chip words stay the facts that differ: "not public" is a tag, not a chip.
    expect(chipsOf(changed.sets[0].segments[0], new Set(), 99)).toEqual(["fragment", "gaps", "played (possible)", "by Pat Speaker"]);
  });

  it("gives a plain row no tag", () => {
    expect(rowTags(doc.sets[0].segments[1])).toEqual([]);
  });
});

describe("a performance open in its song's panel (HSA-535)", () => {
  const list = [1, 2, 3].map((n) => ({ segmentId: 40 + n, date: `1978-03-0${n}`, place: n === 2 ? "" : "Test Hall" }));
  const href = (id: number) => `/admin/works/5?play=${id}`;

  it("knows its place in the list and the performances before and after it", () => {
    expect(openSongPerformance(list, 42, href)).toEqual({
      performance: list[1],
      position: 2,
      count: 3,
      earlier: { href: "/admin/works/5?play=41", label: "1978-03-01 · Test Hall" },
      later: { href: "/admin/works/5?play=43", label: "1978-03-03 · Test Hall" },
    });
    expect(openSongPerformance(list, 41, href)).toMatchObject({ position: 1, earlier: null, later: { label: "1978-03-02" } });
    expect(openSongPerformance(list, 43, href)?.later).toBeNull();
  });

  it("opens nothing for no performance, or one not in the list", () => {
    expect(openSongPerformance(list, null, href)).toBeNull();
    expect(openSongPerformance(list, 99, href)).toBeNull();
  });

  it("says where it is, with its band", () => {
    expect(songPerformanceWords(6, 9, "Comfort")).toBe("Performance 6 of 9 · Comfort");
    expect(songPerformanceWords(1, 1, null)).toBe("Performance 1 of 1");
  });
});
