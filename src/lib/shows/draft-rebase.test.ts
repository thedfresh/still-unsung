import { describe, expect, it } from "vitest";
import { draftOfData } from "./draft";
import { buildChanges } from "./draft-changes";
import { addNewPassage, lyricsOf } from "./draft-lyrics";
import { addGuest } from "./draft-lineup";
import { rebaseAfterSave } from "./draft-rebase";
import { patchRecording } from "./draft-recordings";
import { addVocal, setVocalRole } from "./draft-vocals";
import type { EditSegment, ShowEditData } from "./edit-types";
import { editSegmentDetails, editShowExtras, leadAs } from "./test-objects";

const segment: EditSegment = {
  id: 30, rev: 1, sortKey: "a", number: "1", workId: 4, workTitle: "Song", delivery: null, extent: "COMPLETE", joinsNext: false, portionNote: null, summary: null,
  workDefaultDelivery: null, cutAtStart: false, cutAtEnd: false, hasGaps: false, details: editSegmentDetails(), lineup: [], vocals: [], portion: [], variantTicks: [], renditions: [], attached: [], pageText: "", publicMark: true,
};
const show = (seg: Partial<EditSegment> = {}, lineup: ShowEditData["lineup"] = []): ShowEditData => ({
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: null, status: "TOOK_PLACE",
  bill: [], lineup, lineupBands: [], instruments: [],
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [{ ...segment, ...seg }] }],
  setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: null, publicHref: null, legacy: null,
  ...editShowExtras(),
});
const guest = (id: number, personId: number, personName: string) => ({ id, rev: 1, personId, personName, absent: false, sings: false, certainty: "CONFIRMED", instruments: [] });
const build = (base: ReturnType<typeof draftOfData>, work: ReturnType<typeof draftOfData>) => buildChanges(base, work, [{ id: 1, label: "Set" }]);

describe("the draft after a partial save", () => {
  it("does not create a song's guest and lead again on the next save", () => {
    const base = draftOfData(show());
    let work = addGuest(base, "seg-30", { id: 9, label: "Gus Guest" }, []);
    work = leadAs(work, "seg-30", { id: 8, label: "Sue Singer" });
    work = addGuest(work, "show", { id: 7, label: "Show Guest" }, []);
    const changes = build(base, work);
    expect(changes).toHaveLength(3);
    const showGuest = changes.find((c) => c.title.includes("Show Guest"))!;
    const ticked = new Set(changes.filter((c) => c !== showGuest).map((c) => c.key));
    const fresh = show({ lineup: [guest(80, 9, "Gus Guest")], vocals: [{ id: 90, rev: 1, personId: 8, personName: "Sue Singer", role: "LEAD", delivery: null, passage: null, scopeNote: null }] });
    const next = rebaseAfterSave(base, work, changes, ticked, fresh)!;
    expect(next).not.toBeNull();
    const seg = next.work.sets[0].segments[0];
    expect(seg.lineup![0]).toMatchObject({ key: "lu-80", id: 80 });
    expect(seg.vocals![0]).toMatchObject({ key: "vo-90", id: 90 });
    expect(build(next.base, next.work).map((c) => c.key)).toEqual([showGuest.key]);
  });
});

describe("the lead vocal of a song", () => {
  it("does not let a harmony become a second lead", () => {
    let doc = leadAs(draftOfData(show()), "seg-30", { id: 8, label: "Sue Singer" });
    doc = addVocal(doc, "seg-30", { id: 6, label: "Hal Harmony" }, "HARMONY");
    const harmony = doc.sets[0].segments[0].vocals!.find((v) => v.role === "HARMONY")!;
    const out = setVocalRole(doc, "seg-30", harmony.key, "LEAD");
    expect(out.sets[0].segments[0].vocals!.filter((v) => v.role === "LEAD")).toHaveLength(1);
    expect(out.sets[0].segments[0].vocals!.find((v) => v.key === harmony.key)!.role).toBe("HARMONY");
  });
});

describe("the recordings after a partial save (HSA-360)", () => {
  const rec = (id: number, citedAt: string[], evidenceOf: number) => ({
    id, rev: 1, recordingTypeId: 1, taper: null, lengthMinutes: 60, inCirculation: true, featured: false, featuredText: null, source: null, recommended: false, showPlayer: false, citedAt, evidenceOf, pageText: "", publicMark: true,
  });
  it("takes what names each surviving recording from the stored data", () => {
    const before = { ...show(), recordingRows: [rec(10, ["a citation"], 1), rec(11, [], 0)] };
    const base = draftOfData(before);
    const work = patchRecording(patchRecording(base, "rec-11", { length: "75" }), "rec-10", { length: "30" });
    const changes = build(base, work);
    // The save changed recording 11 only; the edit of recording 10 stays unsaved. Recording 10 lost its citation and its evidence elsewhere.
    const fresh = { ...show(), recordingRows: [rec(10, [], 0), { ...rec(11, [], 0), rev: 2, lengthMinutes: 75 }] };
    const next = rebaseAfterSave(base, work, changes, new Set(["rec-11"]), fresh)!;
    expect(next).not.toBeNull();
    const ten = next.work.recordings!.find((r) => r.key === "rec-10")!;
    expect(ten).toMatchObject({ citedAt: [], evidenceOf: 0 });
    expect(next.base.recordings!.find((r) => r.key === "rec-10")).toMatchObject({ citedAt: [], evidenceOf: 0 });
  });
});

describe("the lyric records after a partial save (HSA-372)", () => {
  it("keeps the draft when a new passage saved but the passage covered that uses it did not", () => {
    const base = draftOfData(show());
    const work = addNewPassage(base, "seg-30", "VERSE", []);
    const changes = build(base, work);
    expect(changes.map((c) => c.key)).toEqual(["psg-new1", "pe-new2"]);
    // Only the passage saved: no saved record names it, so it is found by its work and label.
    const fresh = { ...show(), workPassageRows: [{ id: 99, workId: 4, label: "verse 1" }] };
    const next = rebaseAfterSave(base, work, changes, new Set(["psg-new1"]), fresh);
    expect(next).not.toBeNull();
    const lyrics = lyricsOf(next!.work.sets[0].segments[0]);
    expect(lyrics.newPassages).toEqual([]);
    expect(lyrics.portion).toMatchObject([{ key: "pe-new2", id: null, passage: { ref: "p-99", label: "verse 1" } }]);
  });
});
