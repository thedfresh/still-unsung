import { describe, expect, it } from "vitest";
import type { NoteRow } from "@/lib/records/edit-types";
import type { CreditRow, WorkDraft } from "./edit-types";
import { buildWorkEdits, nameLists } from "./work-edits";

const date = { year: "", month: "", day: "", endYear: "", endMonth: "", endDay: "", asWritten: "", certainty: "CONFIRMED" };

function baseDraft(): WorkDraft {
  return {
    fields: {
      title: "Ripple",
      titleStatus: "KNOWN",
      workKindId: 1,
      traditional: false,
      defaultDelivery: "",
      writtenForBandId: null,
      writtenForBandLabel: "",
      writtenForPersonId: null,
      writtenForPersonLabel: "",
      writtenForCertainty: "CONFIRMED",
      date,
      placeWrittenId: null,
      placeWrittenLabel: "",
      timeWritten: "",
      displayVersionId: null,
      pageText: "",
      publicMark: true,
    },
    names: [],
    credits: [],
    singers: [],
    notes: [],
    citations: [],
    externalIds: [],
    references: [],
  };
}

const credit = (patch: Partial<CreditRow>): CreditRow => ({ key: "credit-1", id: 1, rev: 3, removed: false, personId: 7, personLabel: "A", roleId: 1, kind: "AS_CREDITED", certainty: "CONFIRMED", ...patch });
const note = (patch: Partial<NoteRow>): NoteRow => ({ key: "note-1", id: 9, rev: 2, removed: false, attachmentId: 4, body: "Text", publicMark: false, alsoAttachedTo: 0, ...patch });

describe("the work editor's edits", () => {
  it("makes no edit when nothing changed", () => {
    expect(buildWorkEdits(5, 1, baseDraft(), baseDraft())).toEqual({ edits: [], problems: [] });
  });

  it("sends only the fields that changed, with the work's rev", () => {
    const draft = baseDraft();
    draft.fields.title = "Ripple (live)";
    draft.fields.pageText = "A song.";
    const { edits } = buildWorkEdits(5, 4, baseDraft(), draft);
    expect(edits).toEqual([{ op: "update", type: "Work", id: 5, rev: 4, fields: { title: "Ripple (live)", pageText: "A song." } }]);
  });

  it("keeps each shown name among the other names, and spellings apart (item 142)", () => {
    expect(
      nameLists([
        { text: "Ripple (alt)", mark: "shown" },
        { text: "Rippel", mark: "spelling" },
        { text: "Ripple (alt)", mark: "search" },
        { text: " Old title ", mark: "search" },
        { text: "", mark: "shown" },
      ]),
    ).toEqual({ otherNames: ["Ripple (alt)", "Old title"], shownOtherNames: ["Ripple (alt)"], matchSpellings: ["Rippel"] });
  });

  it("refuses a work written for a band and a person, and a credit with no person", () => {
    const draft = baseDraft();
    draft.fields.writtenForBandId = 2;
    draft.fields.writtenForPersonId = 3;
    draft.credits = [credit({ key: "credit-new-1", id: null, personId: null })];
    expect(buildWorkEdits(5, 1, baseDraft(), draft).problems).toEqual(["Written for: pick a band or a person, not both.", "Every credit needs a person."]);
  });

  it("numbers the credits that stay, and deletes a removed one with its rev", () => {
    const base = { ...baseDraft(), credits: [credit({}), credit({ key: "credit-2", id: 2, rev: 6 })] };
    const draft = { ...base, credits: [credit({}), credit({ key: "credit-2", id: 2, rev: 6, removed: true })] };
    expect(buildWorkEdits(5, 1, base, draft).edits).toEqual([{ op: "delete", type: "Credit", id: 2, rev: 6 }]);
    const moved = { ...base, credits: [credit({ key: "credit-2", id: 2, rev: 6 }), credit({})] };
    const edits = buildWorkEdits(5, 1, base, moved).edits;
    expect(edits.map((e) => [e.id, e.fields])).toEqual([
      [2, { position: 0 }],
      [1, { position: 1 }],
    ]);
  });

  it("deletes a removed note with its attachment, and keeps a note that another record uses", () => {
    const own = { ...baseDraft(), notes: [note({})] };
    const shared = { ...baseDraft(), notes: [note({ alsoAttachedTo: 2 })] };
    const gone = (d: WorkDraft): WorkDraft => ({ ...d, notes: d.notes.map((n) => ({ ...n, removed: true })) });
    expect(buildWorkEdits(5, 1, own, gone(own)).edits).toEqual([
      { op: "delete", type: "NoteAttachment", id: 4 },
      { op: "delete", type: "Note", id: 9, rev: 2 },
    ]);
    expect(buildWorkEdits(5, 1, shared, gone(shared)).edits).toEqual([{ op: "delete", type: "NoteAttachment", id: 4 }]);
  });
});
