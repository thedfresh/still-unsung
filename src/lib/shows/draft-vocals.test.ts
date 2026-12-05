import { describe, expect, it } from "vitest";
import { draftOfData, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { inheritedAt } from "./draft-inherited";
import { addGuest, patchEntry, toggleAbsent } from "./draft-lineup";
import { addVocal, leadOf, removeVocal, setLead, setVocalRole } from "./draft-vocals";
import type { EditLineupBand, EditSegment, ShowEditData } from "./edit-types";
import { chipsOf } from "./setlist-row";
import { editSegmentDetails, editShowExtras } from "./test-objects";

const segment: EditSegment = {
  id: 30, rev: 1, sortKey: "a", number: "1", workId: 4, workTitle: "Song", delivery: null, extent: "COMPLETE", joinsNext: false, portionNote: null, summary: null,
  workDefaultDelivery: null, cutAtStart: false, cutAtEnd: false, hasGaps: false, details: editSegmentDetails(), lineup: [], vocals: [], partVocals: [], lyrics: { passages: [], motifs: [], newWords: [] }, attached: [], pageText: "", publicMark: true,
};
const bands: EditLineupBand[] = [{ id: 5, label: "Band", members: [{ personId: 1, name: "Ann Member", instruments: [] }, { personId: 2, name: "Ben Member", instruments: [] }] }];
const show = (over: Partial<EditSegment> = {}, lineup: ShowEditData["lineup"] = []): ShowEditData => ({
  id: 1, rev: 1, title: "Show", year: 1980, month: 1, day: 2, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: { id: 5, label: "Band" }, status: "TOOK_PLACE",
  bill: [], lineup, lineupBands: bands, instruments: [],
  sets: [{ id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments: [{ ...segment, ...over }] }],
  setTypes: [{ id: 1, label: "Set" }], incompleteReasons: [], defaultWorkKindId: null, publicHref: null, legacy: null,
  ...editShowExtras(),
});
const build = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, [{ id: 1, label: "Set" }]);
const memberIds = new Set([1, 2]);
const SEG = "seg-30";
const open = () => draftOfData(show());

describe("the inherited lineup of a song, from the draft", () => {
  it("is the band's members less the show's absences, plus the show's and the set's guests", () => {
    const stored = (id: number, personId: number, personName: string, absent: boolean) => ({ id, rev: 1, personId, personName, absent, sings: false, certainty: "CONFIRMED", instruments: [] });
    const doc = draftOfData(show({}, [stored(70, 1, "Ann Member", true), stored(71, 3, "Cy Guest", false)]));
    const withSet = addGuest(doc, "set-20", { id: 4, label: "Di Guest" }, []);
    expect(inheritedAt(withSet, bands, "set-20").map((p) => p.name)).toEqual(["Ben Member", "Cy Guest", "Di Guest"]);
  });
});

describe("the chips of who played and sang", () => {
  it("shows nothing for the plain lineup", () => {
    expect(chipsOf(open().sets[0].segments[0], memberIds)).toEqual([]);
  });

  it("shows only the exceptions: a guest, a guest who sings, a member not on the song, a lead vocal", () => {
    let doc = toggleAbsent(open(), SEG, { id: 2, label: "Ben Member" });
    doc = addGuest(doc, SEG, { id: 9, label: "Gus Guest" }, []);
    doc = patchEntry(doc, SEG, "lu-new2", { sings: true });
    doc = setLead(doc, SEG, { id: 8, label: "Sue Singer" });
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual(["+ Gus Guest", "Gus Guest sings", "− Ben Member", "lead: Sue Singer"]);
  });

  it("calls a band member's entry a member, not a guest, and drops a taken-back lead", () => {
    let doc = addGuest(open(), SEG, { id: 1, label: "Ann Member" }, []);
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual([]);
    doc = setLead(doc, SEG, { id: 8, label: "Sue Singer" });
    doc = setLead(doc, SEG, null);
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual([]);
  });

  it("says 'unknown' for a stored lead singer who is not known", () => {
    const doc = draftOfData(show({ vocals: [{ id: 5, rev: 1, personId: null, personName: null, role: "LEAD" }] }));
    expect(chipsOf(doc.sets[0].segments[0], memberIds)).toEqual(["lead: unknown"]);
  });
});

describe("the vocal entries of a song in the draft", () => {
  it("makes no entry for a blank lead, and one for a person", () => {
    const base = open();
    expect(leadOf(base.sets[0].segments[0])).toBeUndefined();
    expect(build(base, setLead(base, SEG, null))).toEqual([]);
    const [created] = build(base, setLead(base, SEG, { id: 8, label: "Sue Singer" }));
    expect(created).toMatchObject({ kind: "new", edits: [{ op: "create", type: "VocalEntry", fields: { segmentId: 30, personId: 8, role: "LEAD" } }] });
    expect(created.needs).toEqual([]);
  });

  it("changes, then removes, a stored lead; harmony and backing are separate entries", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD" }] }));
    // Another person: the old entry goes with what hangs from it, and a new entry is made (HSA-352).
    const swapped = build(base, setLead(base, SEG, { id: 9, label: "Gus Guest" }));
    expect(swapped.map((c) => c.kind).sort()).toEqual(["new", "removed"]);
    expect(swapped.find((c) => c.kind === "removed")).toMatchObject({ edits: [{ op: "delete", type: "VocalEntry", id: 5, rev: 2, withParts: true }] });
    expect(swapped.find((c) => c.kind === "new")).toMatchObject({ edits: [{ op: "create", type: "VocalEntry", fields: { personId: 9, role: "LEAD" } }] });
    // The same person again changes nothing; a role change is still an update.
    expect(build(base, setLead(base, SEG, { id: 8, label: "Sue Singer" }))).toEqual([]);
    const [changed] = build(base, setVocalRole(base, SEG, "vo-5", "HARMONY"));
    expect(changed).toMatchObject({ kind: "changed", edits: [{ op: "update", type: "VocalEntry", id: 5, rev: 2, fields: { role: "HARMONY" } }] });
    const [gone] = build(base, setLead(base, SEG, null));
    expect(gone).toMatchObject({ kind: "removed", edits: [{ op: "delete", type: "VocalEntry", id: 5, rev: 2, withParts: true }] });
    expect(build(base, setLead(setLead(base, SEG, null), SEG, { id: 8, label: "Sue Singer" }))).toEqual([]);
    const backing = addVocal(base, SEG, { id: 7, label: "Pat Harmony" }, "BACKING");
    expect(build(base, backing)).toMatchObject([{ kind: "new", title: "Backing of segment 1: Pat Harmony", edits: [{ fields: { role: "BACKING", personId: 7 } }] }]);
    expect(build(base, removeVocal(backing, SEG, "vo-new1"))).toEqual([]);
  });

  it("picking another lead and then the stored one again is no change (HSA-352)", () => {
    const base = draftOfData(show({ vocals: [{ id: 5, rev: 2, personId: 8, personName: "Sue Singer", role: "LEAD" }] }));
    const [sue, gus, pat] = [{ id: 8, label: "Sue Singer" }, { id: 9, label: "Gus Guest" }, { id: 7, label: "Pat Harmony" }];
    expect(build(base, setLead(setLead(base, SEG, gus), SEG, sue))).toEqual([]);
    expect(build(base, setLead(setLead(setLead(setLead(base, SEG, gus), SEG, pat), SEG, sue), SEG, sue))).toEqual([]);
    const back = setLead(setLead(setLead(base, SEG, gus), SEG, pat), SEG, sue);
    expect(build(base, back)).toEqual([]);
    expect(back.sets[0].segments[0].vocals).toHaveLength(1);
    // Another person at the end: still one removal and one creation.
    const other = build(base, setLead(setLead(base, SEG, gus), SEG, pat));
    expect(other.map((c) => c.kind).sort()).toEqual(["new", "removed"]);
    expect(other.find((c) => c.kind === "new")).toMatchObject({ edits: [{ fields: { personId: 7 } }] });
  });

  it("writes a segment's own guest with the segment's ID", () => {
    const base = open();
    const [entry] = build(base, addGuest(base, SEG, { id: 9, label: "Gus Guest" }, []));
    expect(entry.edits[0]).toMatchObject({ fields: { segmentId: 30, personId: 9 } });
    expect(entry.title).toBe("Also on segment 1: Gus Guest");
  });
});
