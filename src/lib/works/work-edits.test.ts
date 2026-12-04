import { describe, expect, it } from "vitest";
import type { NoteRow } from "@/lib/records/edit-types";
import { coverPatch, coverValue } from "./credit-cover";
import type { CreditRow,WorkDraft } from "./edit-types";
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

const credit = (patch: Partial<CreditRow>): CreditRow => ({ key: "credit-1", id: 1, rev: 3, removed: false, personId: 7, personLabel: "A", roleId: 1, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED", ...patch });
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

  it("makes a new person of a credit first, once for one name, and points the credits at it (item 152)", () => {
    const draft = baseDraft();
    draft.credits = [
      credit({ key: "credit-new1", id: null, personId: -1, personLabel: "Gus Smith" }),
      credit({ key: "credit-new2", id: null, personId: -1, personLabel: "Gus Smith", roleId: 2 }),
      credit({ key: "credit-new3", id: null, personId: -2, personLabel: "Ann Lee" }),
    ];
    const { edits, problems } = buildWorkEdits(5, 1, baseDraft(), draft);
    expect(problems).toEqual([]);
    expect(edits.map((e) => [e.op, e.type])).toEqual([["create", "Person"], ["create", "Person"], ["create", "Credit"], ["create", "Credit"], ["create", "Credit"]]);
    expect(edits[0]).toEqual({ op: "create", type: "Person", ref: "new-person-1", fields: { name: "Gus Smith" } });
    expect(edits[0].fields).not.toHaveProperty("key");
    expect(edits.slice(2).map((e) => e.fields?.personId)).toEqual([{ ref: "new-person-1" }, { ref: "new-person-1" }, { ref: "new-person-2" }]);
  });

  it("makes no person of a new credit that was removed", () => {
    const draft = baseDraft();
    draft.credits = [credit({ key: "credit-new1", id: null, personId: -1, personLabel: "Gus Smith", removed: true })];
    expect(buildWorkEdits(5, 1, baseDraft(), draft).edits).toEqual([]);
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

  it("writes one shape for each thing a credit covers, and an update when the choice changes", () => {
    const shape = (patch: Partial<CreditRow>) => {
      const draft = { ...baseDraft(), credits: [credit({ key: "credit-new-1", id: null, ...patch })] };
      const edit = buildWorkEdits(5, 1, baseDraft(), draft).edits[0];
      const { workId, versionId, passageId } = edit.fields as Record<string, unknown>;
      return { workId, versionId, passageId };
    };
    expect(shape({})).toEqual({ workId: 5, versionId: null, passageId: null });
    expect(shape({ versionId: 8 })).toEqual({ workId: null, versionId: 8, passageId: null });
    expect(shape({ passageId: 9 })).toEqual({ workId: 5, versionId: null, passageId: 9 });

    const base = { ...baseDraft(), credits: [credit({})] };
    const toVersion = { ...base, credits: [credit({ versionId: 8 })] };
    expect(buildWorkEdits(5, 1, base, toVersion).edits).toEqual([{ op: "update", type: "Credit", id: 1, rev: 3, fields: { workId: null, versionId: 8 } }]);
    const back = { ...base, credits: [credit({})] };
    expect(buildWorkEdits(5, 1, toVersion, back).edits).toEqual([{ op: "update", type: "Credit", id: 1, rev: 3, fields: { workId: 5, versionId: null } }]);
  });

  it("reads a cover value and gives its patch back", () => {
    expect(coverValue({ versionId: null, passageId: null })).toBe("work");
    expect(coverPatch(coverValue({ versionId: 8, passageId: null }))).toEqual({ versionId: 8, passageId: null });
    expect(coverPatch(coverValue({ versionId: null, passageId: 9 }))).toEqual({ versionId: null, passageId: 9 });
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
